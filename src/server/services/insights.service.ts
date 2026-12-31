/**
 * Read-only views across the whole library: the Today dashboard, yearly goals and statistics.
 * They replay every session the reader has logged; a heavy reader has a few thousand, which is
 * cheap to replay per request (see docs/ARCHITECTURE.md, known limitations).
 */
import { addDays, fromDbDate, yearOf, type IsoDate } from '@/domain/dates';
import { cumulativeByMonth, goalPace, type GoalPace } from '@/domain/goal';
import { streaks } from '@/domain/streaks';
import { yearStats, type FinishedReadFact, type SessionFact } from '@/domain/stats';
import type { GoalInput } from '@/lib/schemas';
import { prisma } from '../db';
import { notFound } from '../http/errors';
import type { PublicUser } from './auth.service';
import { getQueue, listReads, todayFor } from './reads.service';
import { loadSessions, replayOf } from './views';

interface Facts {
  sessions: SessionFact[];
  finished: Array<
    FinishedReadFact & {
      readId: string;
      bookId: string;
      author: string;
      coverColor: string;
    }
  >;
}

async function loadFacts(userId: string): Promise<Facts> {
  const reads = await prisma.read.findMany({
    where: { userId },
    select: {
      id: true,
      bookId: true,
      status: true,
      startedOn: true,
      finishedOn: true,
      rating: true,
      book: {
        select: {
          title: true,
          author: true,
          format: true,
          length: true,
          genre: true,
          coverColor: true,
        },
      },
    },
  });
  const loaded = await loadSessions(
    prisma,
    reads.map((r) => r.id),
  );
  const sessions: SessionFact[] = [];
  const finished: Facts['finished'] = [];
  for (const r of reads) {
    for (const s of replayOf(loaded, r.id).sessions) {
      sessions.push({ date: s.date, format: r.book.format, units: s.units, minutes: s.minutes });
    }
    if (r.status === 'FINISHED' && r.finishedOn && r.startedOn) {
      finished.push({
        readId: r.id,
        bookId: r.bookId,
        title: r.book.title,
        author: r.book.author,
        coverColor: r.book.coverColor,
        format: r.book.format,
        length: r.book.length,
        genre: r.book.genre,
        rating: r.rating,
        startedOn: fromDbDate(r.startedOn),
        finishedOn: fromDbDate(r.finishedOn),
      });
    }
  }
  finished.sort((a, b) => (a.finishedOn < b.finishedOn ? 1 : a.finishedOn > b.finishedOn ? -1 : 0));
  return { sessions, finished };
}

const readingDays = (sessions: SessionFact[]) =>
  sessions.filter((s) => s.units > 0 || (s.minutes ?? 0) > 0).map((s) => s.date);

function sumUnits(sessions: SessionFact[], filter: (s: SessionFact) => boolean) {
  let pages = 0;
  let minutes = 0;
  for (const s of sessions) {
    if (!filter(s)) continue;
    if (s.format === 'AUDIO') minutes += s.units;
    else pages += s.units;
  }
  return { pages, audioMinutes: minutes };
}

// Goals -------------------------------------------------------------------------------------

export interface GoalReport {
  year: number;
  today: IsoDate;
  goal: { targetBooks: number; targetPages: number | null } | null;
  pace: GoalPace | null;
  pagesPace: GoalPace | null;
  finishedCount: number;
  pagesRead: number;
  /** Cumulative books at each month end (null for months still to come). */
  cumulative: Array<number | null>;
  finished: Array<{
    readId: string;
    bookId: string;
    title: string;
    author: string;
    coverColor: string;
    finishedOn: IsoDate;
    rating: number | null;
  }>;
}

export async function getGoal(user: PublicUser, year: number): Promise<GoalReport> {
  const today = todayFor(user);
  const [goal, facts] = await Promise.all([
    prisma.goal.findUnique({ where: { userId_year: { userId: user.id, year } } }),
    loadFacts(user.id),
  ]);
  const finished = facts.finished.filter((f) => yearOf(f.finishedOn) === year);
  const pagesRead = sumUnits(facts.sessions, (s) => yearOf(s.date) === year).pages;
  return {
    year,
    today,
    goal: goal ? { targetBooks: goal.targetBooks, targetPages: goal.targetPages } : null,
    pace: goal
      ? goalPace({ year, targetBooks: goal.targetBooks, finished: finished.length, today })
      : null,
    pagesPace:
      goal?.targetPages != null
        ? goalPace({ year, targetBooks: goal.targetPages, finished: pagesRead, today })
        : null,
    finishedCount: finished.length,
    pagesRead,
    cumulative: cumulativeByMonth(
      finished.map((f) => f.finishedOn),
      year,
      today,
    ),
    finished: finished.map((f) => ({
      readId: f.readId,
      bookId: f.bookId,
      title: f.title,
      author: f.author,
      coverColor: f.coverColor,
      finishedOn: f.finishedOn,
      rating: f.rating,
    })),
  };
}

export async function setGoal(user: PublicUser, year: number, input: GoalInput) {
  await prisma.goal.upsert({
    where: { userId_year: { userId: user.id, year } },
    create: { userId: user.id, year, ...input },
    update: input,
  });
  return getGoal(user, year);
}

export async function deleteGoal(user: PublicUser, year: number): Promise<void> {
  const { count } = await prisma.goal.deleteMany({ where: { userId: user.id, year } });
  if (count === 0) throw notFound('Goal');
}

// Today -------------------------------------------------------------------------------------

export async function getToday(user: PublicUser) {
  const today = todayFor(user);
  const year = yearOf(today);
  const [reading, queue, facts, goal] = await Promise.all([
    listReads(user, ['READING', 'PAUSED']),
    getQueue(user),
    loadFacts(user.id),
    prisma.goal.findUnique({ where: { userId_year: { userId: user.id, year } } }),
  ]);
  const finishedThisYear = facts.finished.filter((f) => yearOf(f.finishedOn) === year).length;
  const last7: Array<{ date: IsoDate; pages: number; audioMinutes: number }> = [];
  for (let i = 6; i >= 0; i -= 1) {
    const date = addDays(today, -i);
    last7.push({ date, ...sumUnits(facts.sessions, (s) => s.date === date) });
  }
  return {
    today,
    reading: reading.sort((a, b) => (a.status === b.status ? 0 : a.status === 'READING' ? -1 : 1)),
    upNext: queue.slice(0, 5),
    queueLength: queue.length,
    streak: streaks(readingDays(facts.sessions), today),
    todayTotals: last7[6]!,
    last7,
    goal: goal
      ? goalPace({ year, targetBooks: goal.targetBooks, finished: finishedThisYear, today })
      : null,
    finishedThisYear,
    recentlyFinished: facts.finished.slice(0, 3).map((f) => ({
      readId: f.readId,
      bookId: f.bookId,
      title: f.title,
      author: f.author,
      coverColor: f.coverColor,
      finishedOn: f.finishedOn,
      rating: f.rating,
    })),
  };
}

// Stats -------------------------------------------------------------------------------------

export async function getStats(user: PublicUser, year: number) {
  const today = todayFor(user);
  const facts = await loadFacts(user.id);
  const years = new Set<number>([yearOf(today)]);
  for (const s of facts.sessions) years.add(yearOf(s.date));
  for (const f of facts.finished) years.add(yearOf(f.finishedOn));
  const stats = yearStats(year, facts.finished, facts.sessions);
  return {
    today,
    ...stats,
    streak: streaks(readingDays(facts.sessions), today),
    years: [...years].sort((a, b) => b - a),
    topRated: facts.finished
      .filter((f) => yearOf(f.finishedOn) === year && f.rating !== null)
      .sort((a, b) => b.rating! - a.rating! || (a.finishedOn < b.finishedOn ? 1 : -1))
      .slice(0, 5)
      .map((f) => ({
        readId: f.readId,
        bookId: f.bookId,
        title: f.title,
        author: f.author,
        rating: f.rating,
        coverColor: f.coverColor,
      })),
  };
}
