/**
 * Yearly reading goal pacing: "24 books in 2027 — you're 1.5 books ahead".
 *
 * The expected count grows linearly through the year in the reader's time zone, counted at the end
 * of today: on 1 July of a 365-day year, 182/365 of the target is expected. A finished re-read
 * counts as a book; a book you didn't finish doesn't.
 */
import { dayOfYear, daysInYear, yearOf, type IsoDate } from './dates';

export interface GoalPaceInput {
  year: number;
  targetBooks: number;
  finished: number;
  today: IsoDate;
}

export type GoalState = 'COMPLETE' | 'AHEAD' | 'ON_PACE' | 'BEHIND' | 'MISSED' | 'NOT_STARTED';

export interface GoalPace {
  year: number;
  targetBooks: number;
  finished: number;
  /** Books expected by the end of today if reading evenly through the year. */
  expected: number;
  /** finished − expected, one decimal (positive = ahead). */
  difference: number;
  state: GoalState;
  /** finished / elapsed days × days in the year, or null before the year starts. */
  projected: number | null;
  remaining: number;
  /** Books a week still needed, or null when the year is over or the goal is met. */
  perWeekNeeded: number | null;
  daysElapsed: number;
  daysInYear: number;
}

/** Within half a book of the schedule counts as on pace. */
const TOLERANCE = 0.5;
const round1 = (n: number) => Math.round(n * 10) / 10;

export function goalPace({ year, targetBooks, finished, today }: GoalPaceInput): GoalPace {
  const total = daysInYear(year);
  const currentYear = yearOf(today);
  const elapsed = year < currentYear ? total : year > currentYear ? 0 : dayOfYear(today);
  const expected = (targetBooks * elapsed) / total;
  const difference = round1(finished - expected);
  const remaining = Math.max(0, targetBooks - finished);
  const daysLeft = total - elapsed;

  let state: GoalState;
  if (finished >= targetBooks) state = 'COMPLETE';
  else if (elapsed === 0) state = 'NOT_STARTED';
  else if (daysLeft === 0) state = 'MISSED';
  else if (difference >= TOLERANCE) state = 'AHEAD';
  else if (difference <= -TOLERANCE) state = 'BEHIND';
  else state = 'ON_PACE';

  return {
    year,
    targetBooks,
    finished,
    expected: round1(expected),
    difference,
    state,
    projected: elapsed > 0 ? Math.round((finished / elapsed) * total) : null,
    remaining,
    perWeekNeeded: remaining > 0 && daysLeft > 0 ? round1(remaining / (daysLeft / 7)) : null,
    daysElapsed: elapsed,
    daysInYear: total,
  };
}

/**
 * Cumulative finished books at the end of each month of `year`, for the goal chart. Months after
 * today's are null (not drawn yet).
 */
export function cumulativeByMonth(
  finishedDates: readonly IsoDate[],
  year: number,
  today: IsoDate,
): Array<number | null> {
  const perMonth = new Array<number>(12).fill(0);
  for (const d of finishedDates) if (yearOf(d) === year) perMonth[Number(d.slice(5, 7)) - 1]! += 1;
  const currentYear = yearOf(today);
  const lastMonth = year < currentYear ? 12 : year > currentYear ? 0 : Number(today.slice(5, 7));
  let running = 0;
  return perMonth.map((n, i) => {
    running += n;
    return i < lastMonth ? running : null;
  });
}
