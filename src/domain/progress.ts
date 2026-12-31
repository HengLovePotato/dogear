/**
 * Progress is replayed from a read's sessions, never stored.
 *
 * A session records where the reader was at the end of it ("I'm on page 212"). Replaying the
 * sessions in order (date, then entry time) gives each one a start position and the number of new
 * units it covered: `units = max(0, end − furthest so far)`. Going back to re-read a chapter never
 * counts pages twice, a backdated session slots into the right place, and deleting a session simply
 * changes the replay. See docs/adr/0003-progress-as-replayed-positions.md.
 */
import type { IsoDate } from './dates';

export interface SessionInput {
  id: string;
  date: IsoDate;
  endPosition: number;
  minutes: number | null;
  createdAt: Date;
}

export interface ReplayedSession extends SessionInput {
  startPosition: number;
  /** New pages (or minutes, for audiobooks) this session added. */
  units: number;
}

export interface Replay {
  /** Furthest position reached. */
  position: number;
  sessions: ReplayedSession[];
  /** New units per local date. */
  unitsByDate: Map<IsoDate, number>;
  /** Minutes spent per local date (only sessions that recorded time). */
  minutesByDate: Map<IsoDate, number>;
  lastDate: IsoDate | null;
}

export function compareSessions(a: SessionInput, b: SessionInput): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  const t = a.createdAt.getTime() - b.createdAt.getTime();
  if (t !== 0) return t;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function replay(sessions: readonly SessionInput[]): Replay {
  const ordered = [...sessions].sort(compareSessions);
  let furthest = 0;
  const unitsByDate = new Map<IsoDate, number>();
  const minutesByDate = new Map<IsoDate, number>();
  const out: ReplayedSession[] = [];
  for (const s of ordered) {
    const units = Math.max(0, s.endPosition - furthest);
    out.push({ ...s, startPosition: furthest, units });
    furthest = Math.max(furthest, s.endPosition);
    unitsByDate.set(s.date, (unitsByDate.get(s.date) ?? 0) + units);
    if (s.minutes) minutesByDate.set(s.date, (minutesByDate.get(s.date) ?? 0) + s.minutes);
  }
  return {
    position: furthest,
    sessions: out,
    unitsByDate,
    minutesByDate,
    lastDate: ordered.length ? ordered[ordered.length - 1]!.date : null,
  };
}

/** Furthest position reached by the end of `date` (sessions on that date included). */
export function positionAsOf(sessions: readonly SessionInput[], date: IsoDate): number {
  let furthest = 0;
  for (const s of sessions) if (s.date <= date) furthest = Math.max(furthest, s.endPosition);
  return furthest;
}

export type PositionInput = { endPosition: number } | { amount: number };

/**
 * Works out where a new session ends. `amount` is "I read 30 pages" and is added to the position
 * as of the session's date; `endPosition` is "I'm on page 212". Throws a reason code when the
 * session wouldn't move the reader forward or would run past the end of the book.
 */
export function resolveEndPosition(
  input: PositionInput,
  sessions: readonly SessionInput[],
  date: IsoDate,
  length: number,
):
  | { ok: true; endPosition: number; startPosition: number }
  | { ok: false; reason: 'NOT_AHEAD' | 'PAST_END'; position: number } {
  const position = positionAsOf(sessions, date);
  const end = 'amount' in input ? position + input.amount : input.endPosition;
  if (end > length) return { ok: false, reason: 'PAST_END', position };
  if (end <= position) return { ok: false, reason: 'NOT_AHEAD', position };
  return { ok: true, endPosition: end, startPosition: position };
}

export function percent(position: number, length: number): number {
  if (length <= 0) return 0;
  return Math.min(100, Math.floor((position / length) * 1000) / 10);
}
