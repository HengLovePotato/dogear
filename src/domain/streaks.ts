/**
 * Reading streaks: consecutive local days with at least one session that moved you forward (or
 * recorded time spent). Today without reading doesn't break the streak yet; it's still alive until
 * midnight, so the current streak counts back from yesterday.
 */
import { addDays, type IsoDate } from './dates';

export interface Streaks {
  current: number;
  longest: number;
  /** True when today already counts. */
  readToday: boolean;
  /** Last date of the longest run, for "your best: 23 days, ending 4 Mar". */
  longestEndedOn: IsoDate | null;
}

export function streaks(readingDays: Iterable<IsoDate>, today: IsoDate): Streaks {
  const days = new Set<IsoDate>();
  for (const d of readingDays) if (d <= today) days.add(d);

  const readToday = days.has(today);
  let current = 0;
  let cursor = readToday ? today : addDays(today, -1);
  while (days.has(cursor)) {
    current += 1;
    cursor = addDays(cursor, -1);
  }

  let longest = 0;
  let longestEndedOn: IsoDate | null = null;
  for (const d of [...days].sort()) {
    if (days.has(addDays(d, -1))) continue; // not the start of a run
    let length = 0;
    let end = d;
    while (days.has(addDays(d, length))) {
      end = addDays(d, length);
      length += 1;
    }
    if (length > longest) {
      longest = length;
      longestEndedOn = end;
    }
  }

  return { current, longest, readToday, longestEndedOn };
}
