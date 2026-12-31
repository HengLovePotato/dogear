import { POST as startReadRoute } from '@/app/api/v1/books/[bookId]/reads/route';
import { GET as queueRoute, PUT as setQueueRoute } from '@/app/api/v1/queue/route';
import { GET as listReadsRoute } from '@/app/api/v1/reads/route';
import {
  DELETE as deleteReadRoute,
  GET as getReadRoute,
  PATCH as patchReadRoute,
} from '@/app/api/v1/reads/[readId]/route';
import { prisma } from '@/server/db';
import { act, addBook, logSession, readingBook } from './api-helpers';
import { call, resetDatabase, signUp } from './helpers';

beforeEach(() => resetDatabase());
afterAll(() => prisma.$disconnect());

describe('read lifecycle', () => {
  it('starts, pauses, resumes and finishes, logging the remaining pages on the finish date', async () => {
    const { cookie } = await signUp();
    const { primary } = await addBook(cookie, { length: 200 });
    const readId = primary.id;

    const started = await act(cookie, readId, { action: 'start', date: '2027-01-10' });
    expect(started.body.read).toMatchObject({
      status: 'READING',
      startedOn: '2027-01-10',
      queuePosition: null,
      allowedActions: ['pause', 'finish', 'abandon'],
    });
    await logSession(cookie, readId, { endPosition: 150, date: '2027-01-12' });
    expect((await act(cookie, readId, { action: 'pause' })).body.read.status).toBe('PAUSED');
    expect((await act(cookie, readId, { action: 'resume' })).body.read.status).toBe('READING');

    const finished = await act(cookie, readId, {
      action: 'finish',
      date: '2027-01-14',
      rating: 4,
      review: 'Loved the ending.',
    });
    expect(finished.status).toBe(200);
    expect(finished.body.read).toMatchObject({
      status: 'FINISHED',
      finishedOn: '2027-01-14',
      rating: 4,
      review: 'Loved the ending.',
      position: 200,
      forecast: null,
      allowedActions: ['reopen'],
    });
    expect(finished.body.read.sessions[0]).toMatchObject({ date: '2027-01-14', units: 50 });
  });

  it('can finish without counting unlogged pages', async () => {
    const { cookie } = await signUp();
    const { readId } = await readingBook(cookie, { length: 300 });
    await logSession(cookie, readId, { endPosition: 280 });
    const res = await act(cookie, readId, { action: 'finish', logRemaining: false });
    expect(res.body.read).toMatchObject({ status: 'FINISHED', position: 280, sessionCount: 1 });
  });

  it('abandons with a reason and can be picked back up', async () => {
    const { cookie } = await signUp();
    const { readId } = await readingBook(cookie);
    await logSession(cookie, readId, { endPosition: 90, date: '2027-01-05' });
    const dnf = await act(cookie, readId, {
      action: 'abandon',
      date: '2027-01-06',
      reason: 'Too slow for now',
    });
    expect(dnf.body.read).toMatchObject({
      status: 'ABANDONED',
      abandonedOn: '2027-01-06',
      abandonReason: 'Too slow for now',
      position: 90,
    });
    const closed = await logSession(cookie, readId, { amount: 10 });
    expect(closed.status).toBe(409);
    expect(closed.body.error.code).toBe('READ_CLOSED');

    const back = await act(cookie, readId, { action: 'reopen' });
    expect(back.body.read).toMatchObject({ status: 'READING', abandonedOn: null, position: 90 });
  });

  it('rejects transitions the state machine does not allow', async () => {
    const { cookie } = await signUp();
    const { primary } = await addBook(cookie);
    const res = await act(cookie, primary.id, { action: 'finish' });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({
      code: 'INVALID_TRANSITION',
      details: { from: 'WANT_TO_READ', action: 'finish', allowed: ['start'] },
    });
    expect((await act(cookie, primary.id, { action: 'fly' })).status).toBe(422);
  });

  it('checks finish and abandon dates against the start, the last session and today', async () => {
    const { cookie } = await signUp();
    const { readId } = await readingBook(cookie, { startedOn: '2027-01-05' });
    await logSession(cookie, readId, { endPosition: 100, date: '2027-01-10' });
    const beforeStart = await act(cookie, readId, { action: 'finish', date: '2027-01-04' });
    expect(beforeStart.body.error.code).toBe('BEFORE_START');
    const beforeLast = await act(cookie, readId, { action: 'abandon', date: '2027-01-09' });
    expect(beforeLast.body.error).toMatchObject({
      code: 'BEFORE_LAST_SESSION',
      details: { lastSessionOn: '2027-01-10' },
    });
    const future = await act(cookie, readId, { action: 'finish', date: '2027-01-16' });
    expect(future.status).toBe(422);
    expect(future.body.error.code).toBe('FUTURE_DATE');
  });

  it('allows only one open read per book, even when "read again" is pressed six times at once', async () => {
    const { cookie } = await signUp();
    const { bookId, readId } = await readingBook(cookie);
    const blocked = await call(startReadRoute, {
      method: 'POST',
      cookie,
      params: { bookId },
      body: { status: 'READING' },
    });
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('OPEN_READ_EXISTS');

    await act(cookie, readId, { action: 'finish' });
    const attempts = await Promise.all(
      Array.from({ length: 6 }, () =>
        call(startReadRoute, {
          method: 'POST',
          cookie,
          params: { bookId },
          body: { status: 'READING' },
        }),
      ),
    );
    expect(attempts.map((a) => a.status).sort()).toEqual([201, 409, 409, 409, 409, 409]);
    expect(await prisma.read.count({ where: { bookId, status: 'READING' } })).toBe(1);

    // Reopening the finished read now collides with the new one.
    const reopen = await act(cookie, readId, { action: 'reopen' });
    expect(reopen.status).toBe(409);
    expect(reopen.body.error.code).toBe('OPEN_READ_EXISTS');
  });

  it('starts a re-read from page zero and counts the book as finished twice', async () => {
    const { cookie } = await signUp();
    const { bookId, readId } = await readingBook(cookie, { length: 100 });
    await act(cookie, readId, { action: 'finish', date: '2027-01-02' });
    const again = await call(startReadRoute, {
      method: 'POST',
      cookie,
      params: { bookId },
      body: { status: 'READING', startedOn: '2027-01-10' },
    });
    expect(again.body.read).toMatchObject({
      status: 'READING',
      position: 0,
      startedOn: '2027-01-10',
    });
    await logSession(cookie, again.body.read.id, { amount: 100 });
    await act(cookie, again.body.read.id, { action: 'finish' });
    const list = await call(listReadsRoute, { cookie, url: '/api/v1/reads?status=FINISHED' });
    expect(list.body.reads).toHaveLength(2);
  });

  it('sets a finish-by date and only rates finished reads', async () => {
    const { cookie } = await signUp();
    const { readId } = await readingBook(cookie, { length: 300 });
    await logSession(cookie, readId, { endPosition: 100, date: '2027-01-05' });
    const target = await call(patchReadRoute, {
      method: 'PATCH',
      cookie,
      params: { readId },
      body: { targetDate: '2027-01-24' },
    });
    expect(target.body.read.targetDate).toBe('2027-01-24');
    expect(target.body.read.forecast.target).toMatchObject({ daysLeft: 10, perDay: 20 });
    const past = await call(patchReadRoute, {
      method: 'PATCH',
      cookie,
      params: { readId },
      body: { targetDate: '2027-01-14' },
    });
    expect(past.body.error.code).toBe('TARGET_IN_PAST');
    const rating = await call(patchReadRoute, {
      method: 'PATCH',
      cookie,
      params: { readId },
      body: { rating: 5 },
    });
    expect(rating.body.error.code).toBe('RATING_NOT_ALLOWED');
    await act(cookie, readId, { action: 'finish' });
    const rated = await call(patchReadRoute, {
      method: 'PATCH',
      cookie,
      params: { readId },
      body: { rating: 5, review: 'Again!' },
    });
    expect(rated.body.read).toMatchObject({ rating: 5, review: 'Again!' });
    const cleared = await call(patchReadRoute, {
      method: 'PATCH',
      cookie,
      params: { readId },
      body: { rating: null },
    });
    expect(cleared.body.read.rating).toBeNull();
  });

  it('the database refuses inconsistent status/date combinations', async () => {
    const { cookie } = await signUp();
    const { readId } = await readingBook(cookie);
    await expect(
      prisma.read.update({ where: { id: readId }, data: { status: 'FINISHED' } }),
    ).rejects.toThrow(/reads_status_dates_chk/);
    await expect(
      prisma.read.update({ where: { id: readId }, data: { rating: 3 } }),
    ).rejects.toThrow(/reads_rating_chk/);
  });

  it('deletes a read and hides other users’ reads', async () => {
    const me = await signUp('Me');
    const them = await signUp('Them');
    const { readId } = await readingBook(me.cookie);
    expect((await call(getReadRoute, { cookie: them.cookie, params: { readId } })).status).toBe(
      404,
    );
    expect((await act(them.cookie, readId, { action: 'pause' })).status).toBe(404);
    expect((await logSession(them.cookie, readId, { amount: 5 })).status).toBe(404);
    const res = await call(deleteReadRoute, {
      method: 'DELETE',
      cookie: me.cookie,
      params: { readId },
    });
    expect(res.status).toBe(204);
    expect((await call(getReadRoute, { cookie: me.cookie, params: { readId } })).status).toBe(404);
  });
});

describe('up-next queue', () => {
  it('orders queued books and reorders them as a whole', async () => {
    const { cookie } = await signUp();
    const a = await addBook(cookie, { title: 'A' });
    const b = await addBook(cookie, { title: 'B' });
    const c = await addBook(cookie, { title: 'C' });
    const ids = [c.primary.id, a.primary.id, b.primary.id];
    const res = await call(setQueueRoute, { method: 'PUT', cookie, body: { readIds: ids } });
    expect(res.status).toBe(200);
    expect(res.body.queue.map((q: any) => q.book.title)).toEqual(['C', 'A', 'B']);
    expect(res.body.queue.map((q: any) => q.queuePosition)).toEqual([0, 1, 2]);

    const partial = await call(setQueueRoute, {
      method: 'PUT',
      cookie,
      body: { readIds: [a.primary.id, b.primary.id] },
    });
    expect(partial.status).toBe(409);
    expect(partial.body.error.code).toBe('QUEUE_MISMATCH');
    const dupes = await call(setQueueRoute, {
      method: 'PUT',
      cookie,
      body: { readIds: [a.primary.id, a.primary.id, b.primary.id] },
    });
    expect(dupes.status).toBe(409);

    // Starting a queued book takes it out of the queue.
    await logSession(cookie, c.primary.id, { amount: 10 });
    const after = await call(queueRoute, { cookie });
    expect(after.body.queue.map((q: any) => q.book.title)).toEqual(['A', 'B']);
  });
});
