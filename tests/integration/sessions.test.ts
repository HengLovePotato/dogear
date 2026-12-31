import { PATCH as patchBookRoute } from '@/app/api/v1/books/[bookId]/route';
import { GET as sessionsRoute } from '@/app/api/v1/reads/[readId]/sessions/route';
import { DELETE as deleteSessionRoute } from '@/app/api/v1/reading-sessions/[sessionId]/route';
import { setClock } from '@/server/clock';
import { prisma } from '@/server/db';
import { act, addBook, logSession, readingBook } from './api-helpers';
import { call, resetDatabase, signUp } from './helpers';

beforeEach(() => resetDatabase());
afterAll(() => prisma.$disconnect());

describe('reading sessions', () => {
  it('logs "I am on page N" and "I read N pages", with replayed units', async () => {
    const { cookie } = await signUp();
    const { readId } = await readingBook(cookie, { length: 320 });
    const first = await logSession(cookie, readId, {
      endPosition: 48,
      minutes: 50,
      date: '2027-01-14',
      note: 'Strong opening',
    });
    expect(first.status).toBe(201);
    expect(first.body.session).toMatchObject({
      date: '2027-01-14',
      startPosition: 0,
      endPosition: 48,
      units: 48,
      minutes: 50,
      note: 'Strong opening',
    });
    const second = await logSession(cookie, readId, { amount: 32 });
    expect(second.body.session).toMatchObject({
      date: '2027-01-15',
      startPosition: 48,
      endPosition: 80,
    });
    expect(second.body.read).toMatchObject({ position: 80, percent: 25, sessionCount: 2 });
    expect(second.body.reachedEnd).toBe(false);
    // 80 pages over the last 14 days ≈ 5.7 a day: 240 more pages take 42 days from tomorrow.
    expect(second.body.read.forecast).toMatchObject({
      remaining: 240,
      pacePerDay: 5.7,
      readToday: true,
    });
    expect(second.body.read.forecast.forecastDate).toBe('2027-02-26');
  });

  it('rejects sessions that do not move forward, run past the end, or are dated wrongly', async () => {
    const { cookie } = await signUp();
    const { readId } = await readingBook(cookie, { length: 100, startedOn: '2027-01-05' });
    await logSession(cookie, readId, { endPosition: 60 });

    const behind = await logSession(cookie, readId, { endPosition: 60 });
    expect(behind.status).toBe(422);
    expect(behind.body.error).toMatchObject({ code: 'NOT_AHEAD', details: { position: 60 } });
    const past = await logSession(cookie, readId, { amount: 41 });
    expect(past.body.error).toMatchObject({ code: 'PAST_END', details: { length: 100 } });
    const future = await logSession(cookie, readId, { amount: 1, date: '2027-01-16' });
    expect(future.body.error.code).toBe('FUTURE_DATE');
    const early = await logSession(cookie, readId, { amount: 1, date: '2027-01-04' });
    expect(early.body.error.code).toBe('BEFORE_START');
    const both = await logSession(cookie, readId, { amount: 1, endPosition: 70 });
    expect(both.status).toBe(422);
    const neither = await logSession(cookie, readId, { minutes: 20 });
    expect(neither.status).toBe(422);
  });

  it('flags the last page so the reader can finish', async () => {
    const { cookie } = await signUp();
    const { readId } = await readingBook(cookie, { length: 100 });
    const res = await logSession(cookie, readId, { endPosition: 100 });
    expect(res.body.reachedEnd).toBe(true);
    expect(res.body.read.status).toBe('READING');
  });

  it('starts a queued book and resumes a paused one when a session is logged', async () => {
    const { cookie } = await signUp();
    const { primary } = await addBook(cookie);
    const started = await logSession(cookie, primary.id, { amount: 10, date: '2027-01-13' });
    expect(started.body.read).toMatchObject({
      status: 'READING',
      startedOn: '2027-01-13',
      queuePosition: null,
    });
    await act(cookie, primary.id, { action: 'pause' });
    const resumed = await logSession(cookie, primary.id, { amount: 10 });
    expect(resumed.body.read.status).toBe('READING');
  });

  it('slots a backdated session into the replay without double counting', async () => {
    const { cookie } = await signUp();
    const { readId } = await readingBook(cookie, { length: 400 });
    await logSession(cookie, readId, { endPosition: 50, date: '2027-01-02' });
    await logSession(cookie, readId, { endPosition: 200, date: '2027-01-10' });
    // Forgot a session on the 6th; "30 pages" is added to where you were that day.
    const backdated = await logSession(cookie, readId, { amount: 30, date: '2027-01-06' });
    expect(backdated.body.session).toMatchObject({ startPosition: 50, endPosition: 80, units: 30 });
    const list = await call(sessionsRoute, { cookie, params: { readId } });
    expect(list.body.sessions.map((s: any) => [s.date, s.units])).toEqual([
      ['2027-01-10', 120],
      ['2027-01-06', 30],
      ['2027-01-02', 50],
    ]);
    expect(backdated.body.read.position).toBe(200);
  });

  it('deletes a session and replays the rest', async () => {
    const { cookie } = await signUp();
    const { readId } = await readingBook(cookie);
    const a = await logSession(cookie, readId, { endPosition: 40, date: '2027-01-03' });
    await logSession(cookie, readId, { endPosition: 100, date: '2027-01-04' });
    const res = await call(deleteSessionRoute, {
      method: 'DELETE',
      cookie,
      params: { sessionId: a.body.session.id },
    });
    expect(res.status).toBe(200);
    expect(res.body.read.sessions).toEqual([
      expect.objectContaining({ date: '2027-01-04', startPosition: 0, units: 100 }),
    ]);
    const other = await signUp('Other');
    const stolen = await call(deleteSessionRoute, {
      method: 'DELETE',
      cookie: other.cookie,
      params: { sessionId: res.body.read.sessions[0].id },
    });
    expect(stolen.status).toBe(404);
  });

  it('counts the reader’s local date, not the server’s', async () => {
    // 20:46 UTC on 31 December is already 1 January in Kuala Lumpur.
    setClock('2026-12-31T20:46:00Z');
    const { cookie } = await signUp('Mei', 'Asia/Kuala_Lumpur');
    const { primary } = await addBook(cookie, { status: 'READING' });
    expect(primary.startedOn).toBe('2027-01-01');
    const res = await logSession(cookie, primary.id, { amount: 25 });
    expect(res.body.session.date).toBe('2027-01-01');
  });

  it('serialises eight simultaneous logs on one read so no pages are lost', async () => {
    const { cookie } = await signUp();
    const { readId } = await readingBook(cookie, { length: 500 });
    const results = await Promise.all(
      Array.from({ length: 8 }, () => logSession(cookie, readId, { amount: 10 })),
    );
    expect(results.every((r) => r.status === 201)).toBe(true);
    const ends = results.map((r) => r.body.session.endPosition).sort((x, y) => x - y);
    expect(ends).toEqual([10, 20, 30, 40, 50, 60, 70, 80]);
    const list = await call(sessionsRoute, { cookie, params: { readId } });
    expect(list.body.sessions.every((s: any) => s.units === 10)).toBe(true);
  });

  it('never lets a length edit race below a session being saved', async () => {
    const { cookie } = await signUp();
    const { bookId, readId } = await readingBook(cookie, { length: 300 });
    await logSession(cookie, readId, { endPosition: 100 });
    const [log, edit] = await Promise.all([
      logSession(cookie, readId, { endPosition: 250 }),
      call(patchBookRoute, { method: 'PATCH', cookie, params: { bookId }, body: { length: 200 } }),
    ]);
    const furthest = await prisma.readingSession.aggregate({ _max: { endPosition: true } });
    const book = await prisma.book.findUniqueOrThrow({ where: { id: bookId } });
    // Whichever went first, the book is never shorter than the furthest logged position.
    expect(book.length).toBeGreaterThanOrEqual(furthest._max.endPosition!);
    expect([log.status, edit.status].sort()).toEqual(log.status === 201 ? [201, 409] : [200, 422]);
  });
});
