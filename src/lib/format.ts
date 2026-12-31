/** Display helpers shared by server and client components. */
import { daysBetween, type IsoDate } from '@/domain/dates';

export type Unit = 'pages' | 'minutes';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTH_NAMES = MONTHS;

/** "4 Jan 2027", or "4 Jan" when `withYear` is false. */
export function formatDate(iso: IsoDate, withYear = true): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[(m ?? 1) - 1]}${withYear ? ` ${y}` : ''}`;
}

/** "today", "yesterday", "tomorrow", "in 3 days", "5 days ago", or a date further out. */
export function relativeDay(iso: IsoDate, today: IsoDate): string {
  const diff = daysBetween(today, iso);
  if (diff === 0) return 'today';
  if (diff === -1) return 'yesterday';
  if (diff === 1) return 'tomorrow';
  if (diff > 1 && diff <= 13) return `in ${diff} days`;
  if (diff < -1 && diff >= -13) return `${-diff} days ago`;
  return formatDate(iso, iso.slice(0, 4) !== today.slice(0, 4));
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;
}

/** 75 → "1 h 15 min", 45 → "45 min", 120 → "2 h". */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** 205 → "3:25" (hours:minutes), for audiobook positions. */
export function clock(minutes: number): string {
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
}

export function formatUnits(n: number, unit: Unit): string {
  return unit === 'minutes' ? formatDuration(n) : plural(n, 'page');
}

/** "p. 212 of 320" or "3:25 of 9:40". */
export function formatPosition(position: number, length: number, unit: Unit): string {
  return unit === 'minutes'
    ? `${clock(position)} of ${clock(length)}`
    : `p. ${position.toLocaleString('en-GB')} of ${length.toLocaleString('en-GB')}`;
}

/**
 * Parses what a reader types for a position: "212" (pages or minutes) or, for audiobooks,
 * "3:25" / "3h25" (hours and minutes). Returns null when it isn't a whole positive number.
 */
export function parsePosition(raw: string, unit: Unit): number | null {
  const value = raw.trim();
  if (/^\d+$/.test(value)) {
    const n = Number(value);
    return n > 0 ? n : null;
  }
  if (unit === 'minutes') {
    const m = /^(\d+)\s*(?::|h)\s*(\d{1,2})\s*(?:m|min)?$/i.exec(value);
    if (m && Number(m[2]) < 60) {
      const n = Number(m[1]) * 60 + Number(m[2]);
      return n > 0 ? n : null;
    }
  }
  return null;
}

export const FORMAT_LABELS = { PRINT: 'Print', EBOOK: 'E-book', AUDIO: 'Audiobook' } as const;

export function stars(rating: number | null): string {
  if (!rating) return '';
  return '★'.repeat(rating) + '☆'.repeat(5 - rating);
}
