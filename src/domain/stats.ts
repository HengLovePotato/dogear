/**
 * Year-in-reading statistics, computed from finished reads and replayed sessions.
 * Pages (print and e-book) and listening minutes (audiobooks) are kept apart: a minute of audio
 * isn't a page.
 */
import { daysBetween, monthOf, yearOf, type IsoDate } from './dates';

export type Format = 'PRINT' | 'EBOOK' | 'AUDIO';

export interface FinishedReadFact {
  title: string;
  format: Format;
  length: number;
  genre: string;
  rating: number | null;
  startedOn: IsoDate;
  finishedOn: IsoDate;
}

export interface SessionFact {
  date: IsoDate;
  format: Format;
  /** New units from the replay. */
  units: number;
  minutes: number | null;
}

export interface MonthStats {
  month: number;
  books: number;
  pages: number;
  audioMinutes: number;
}

export interface YearStats {
  year: number;
  books: number;
  pages: number;
  audioMinutes: number;
  readingDays: number;
  averageRating: number | null;
  /** Median days from start to finish, inclusive. */
  medianDaysToFinish: number | null;
  /** Pages per hour over print/e-book sessions that recorded time. */
  pagesPerHour: number | null;
  months: MonthStats[];
  genres: Array<{ genre: string; books: number }>;
  formats: Record<Format, number>;
  longestBook: { title: string; length: number; format: Format } | null;
  bestMonth: number | null;
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

export function yearStats(
  year: number,
  finished: readonly FinishedReadFact[],
  sessions: readonly SessionFact[],
): YearStats {
  const months: MonthStats[] = Array.from({ length: 12 }, (_, i) => ({
    month: i + 1,
    books: 0,
    pages: 0,
    audioMinutes: 0,
  }));
  const inYear = finished.filter((r) => yearOf(r.finishedOn) === year);
  const formats: Record<Format, number> = { PRINT: 0, EBOOK: 0, AUDIO: 0 };
  const genreCounts = new Map<string, number>();
  for (const r of inYear) {
    months[monthOf(r.finishedOn) - 1]!.books += 1;
    formats[r.format] += 1;
    const g = r.genre.trim() || 'Uncategorised';
    genreCounts.set(g, (genreCounts.get(g) ?? 0) + 1);
  }

  const days = new Set<IsoDate>();
  let pages = 0;
  let audioMinutes = 0;
  let timedPages = 0;
  let timedMinutes = 0;
  for (const s of sessions) {
    if (yearOf(s.date) !== year) continue;
    if (s.units > 0 || (s.minutes ?? 0) > 0) days.add(s.date);
    const m = months[monthOf(s.date) - 1]!;
    if (s.format === 'AUDIO') {
      audioMinutes += s.units;
      m.audioMinutes += s.units;
    } else {
      pages += s.units;
      m.pages += s.units;
      if (s.minutes && s.units > 0) {
        timedPages += s.units;
        timedMinutes += s.minutes;
      }
    }
  }

  const rated = inYear.map((r) => r.rating).filter((r): r is number => r !== null);
  const longest = inYear
    .filter((r) => r.format !== 'AUDIO')
    .reduce<FinishedReadFact | null>(
      (best, r) => (!best || r.length > best.length ? r : best),
      null,
    );
  const best = months.reduce<MonthStats | null>(
    (top, m) => (m.books > 0 && (!top || m.books > top.books) ? m : top),
    null,
  );

  return {
    year,
    books: inYear.length,
    pages,
    audioMinutes,
    readingDays: days.size,
    averageRating: rated.length
      ? Math.round((rated.reduce((a, b) => a + b, 0) / rated.length) * 10) / 10
      : null,
    medianDaysToFinish: median(inYear.map((r) => daysBetween(r.startedOn, r.finishedOn) + 1)),
    pagesPerHour: timedMinutes > 0 ? Math.round((timedPages / timedMinutes) * 60) : null,
    months,
    genres: [...genreCounts]
      .map(([genre, books]) => ({ genre, books }))
      .sort((a, b) => b.books - a.books || a.genre.localeCompare(b.genre)),
    formats,
    longestBook: longest
      ? { title: longest.title, length: longest.length, format: longest.format }
      : null,
    bestMonth: best?.month ?? null,
  };
}
