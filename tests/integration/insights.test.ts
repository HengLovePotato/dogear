import {
  DELETE as deleteGoalRoute,
  GET as goalRoute,
  PUT as setGoalRoute,
} from '@/app/api/v1/goals/[year]/route';
import { GET as statsRoute } from '@/app/api/v1/stats/route';
import { GET as todayRoute } from '@/app/api/v1/today/route';
import { prisma } from '@/server/db';
import { act, addBook, logSession, readingBook } from './api-helpers';
import { call, resetDatabase, signUp } from './helpers';

beforeEach(() => resetDatabase());
afterAll(() => prisma.$disconnect());

describe('today dashboard', () => {
  it('shows reading books first, the queue, streak, last 7 days and goal pace', async () => {
    const { cookie } = await signUp();
    const a = await readingBook(cookie, { title: 'Active', length: 300 });
    const b = await readingBook(cookie, { title: 'Paused', length: 200 });
    await act(cookie, b.readId, { action: 'pause' });
    await addBook(cookie, { title: 'Next up' });
    for (const [date, end] of [
      ['2027-01-12', 30],
      ['2027-01-13', 60],
      ['2027-01-14', 90],
    ] as const) {
      await logSession(cookie, a.readId, { endPosition: end, date });
    }
    await addBook(cookie, {
      title: 'Done',
      status: 'FINISHED',
      finishedOn: '2027-01-08',
      length: 150,
      format: 'AUDIO',
    });
    await call(setGoalRoute, {
      method: 'PUT',
      cookie,
      params: { year: '2027' },
      body: { targetBooks: 24 },
    });

    const res = await call(todayRoute, { cookie });
    expect(res.status).toBe(200);
    const t = res.body;
    expect(t.today).toBe('2027-01-15');
    expect(t.reading.map((r: any) => [r.book.title, r.status])).toEqual([
      ['Active', 'READING'],
      ['Paused', 'PAUSED'],
    ]);
    expect(t.reading[0].readToday).toBe(false);
    expect(t.upNext.map((r: any) => r.book.title)).toEqual(['Next up']);
    expect(t.queueLength).toBe(1);
    expect(t.streak).toMatchObject({ current: 3, longest: 3, readToday: false });
    expect(t.last7.map((d: any) => d.pages)).toEqual([0, 0, 0, 30, 30, 30, 0]);
    expect(t.last7[0].date).toBe('2027-01-09');
    expect(t.todayTotals).toEqual({ date: '2027-01-15', pages: 0, audioMinutes: 0 });
    expect(t.finishedThisYear).toBe(1);
    expect(t.goal).toMatchObject({ targetBooks: 24, finished: 1, state: 'ON_PACE' });
    expect(t.recentlyFinished.map((f: any) => f.title)).toEqual(['Done']);
  });

  it('is empty and calm for a brand-new reader', async () => {
    const { cookie } = await signUp();
    const res = await call(todayRoute, { cookie });
    expect(res.body).toMatchObject({
      reading: [],
      upNext: [],
      goal: null,
      streak: { current: 0, longest: 0 },
    });
  });
});

describe('yearly goals', () => {
  it('sets, reports and removes a goal with books and pages', async () => {
    const { cookie } = await signUp();
    const { readId } = await readingBook(cookie, { length: 400 });
    await logSession(cookie, readId, { endPosition: 400, date: '2027-01-10' });
    await act(cookie, readId, { action: 'finish', date: '2027-01-10' });
    await addBook(cookie, { status: 'FINISHED', finishedOn: '2026-12-30', length: 200 });

    const empty = await call(goalRoute, { cookie, params: { year: '2027' } });
    expect(empty.body).toMatchObject({ goal: null, pace: null, finishedCount: 1, pagesRead: 400 });

    const set = await call(setGoalRoute, {
      method: 'PUT',
      cookie,
      params: { year: '2027' },
      body: { targetBooks: 12, targetPages: 4000 },
    });
    expect(set.status).toBe(200);
    expect(set.body.goal).toEqual({ targetBooks: 12, targetPages: 4000 });
    // Day 15 of 365: 12 × 15/365 ≈ 0.5 books expected, 1 finished.
    expect(set.body.pace).toMatchObject({
      expected: 0.5,
      difference: 0.5,
      state: 'AHEAD',
      projected: 24,
    });
    expect(set.body.pagesPace).toMatchObject({ targetBooks: 4000, finished: 400, state: 'AHEAD' });
    expect(set.body.cumulative.slice(0, 2)).toEqual([1, null]);
    expect(set.body.finished).toHaveLength(1);

    const past = await call(setGoalRoute, {
      method: 'PUT',
      cookie,
      params: { year: '2026' },
      body: { targetBooks: 2 },
    });
    expect(past.body.pace).toMatchObject({ state: 'MISSED', finished: 1, remaining: 1 });
    expect(past.body.cumulative[11]).toBe(1);

    const bad = await call(setGoalRoute, {
      method: 'PUT',
      cookie,
      params: { year: '2027' },
      body: { targetBooks: 0 },
    });
    expect(bad.status).toBe(422);
    expect((await call(goalRoute, { cookie, params: { year: '1999' } })).status).toBe(404);

    expect(
      (await call(deleteGoalRoute, { method: 'DELETE', cookie, params: { year: '2027' } })).status,
    ).toBe(204);
    expect(
      (await call(deleteGoalRoute, { method: 'DELETE', cookie, params: { year: '2027' } })).status,
    ).toBe(404);
  });
});

describe('stats', () => {
  it('summarises a year of reading', async () => {
    const { cookie } = await signUp();
    const { readId } = await readingBook(cookie, {
      title: 'Timed',
      length: 120,
      genre: 'Essays',
      startedOn: '2027-01-02',
    });
    await logSession(cookie, readId, { endPosition: 60, minutes: 60, date: '2027-01-02' });
    await logSession(cookie, readId, { endPosition: 120, minutes: 60, date: '2027-01-03' });
    await act(cookie, readId, { action: 'finish', date: '2027-01-03', rating: 4 });
    await addBook(cookie, {
      title: 'Audio',
      format: 'AUDIO',
      length: 600,
      genre: 'History',
      status: 'FINISHED',
      finishedOn: '2027-01-05',
      rating: 5,
    });
    await addBook(cookie, { title: 'Old', status: 'FINISHED', finishedOn: '2025-06-01' });

    const res = await call(statsRoute, { cookie, url: '/api/v1/stats?year=2027' });
    expect(res.body).toMatchObject({
      year: 2027,
      books: 2,
      pages: 120,
      audioMinutes: 600,
      readingDays: 3,
      averageRating: 4.5,
      pagesPerHour: 60,
      bestMonth: 1,
      formats: { PRINT: 1, EBOOK: 0, AUDIO: 1 },
      longestBook: { title: 'Timed', length: 120 },
      years: [2027, 2025],
    });
    expect(res.body.topRated.map((t: any) => t.title)).toEqual(['Audio', 'Timed']);
    expect(res.body.genres).toEqual([
      { genre: 'Essays', books: 1 },
      { genre: 'History', books: 1 },
    ]);
    const defaultYear = await call(statsRoute, { cookie, url: '/api/v1/stats' });
    expect(defaultYear.body.year).toBe(2027);
    expect((await call(statsRoute, { cookie, url: '/api/v1/stats?year=abc' })).status).toBe(422);
  });
});
