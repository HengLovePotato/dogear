/**
 * Shapes returned by the API (and used by server-rendered pages), plus the loaders that build
 * them. Positions and units are always derived by replaying sessions (src/domain/progress.ts).
 */
import { fromDbDate, type IsoDate } from '@/domain/dates';
import { forecast, type Forecast } from '@/domain/pace';
import { percent, replay, type Replay, type SessionInput } from '@/domain/progress';
import { allowedActions, type ReadAction, type ReadStatus } from '@/domain/read-status';
import type { BookFormat, CoverColor, NoteKind } from '@/generated/prisma/client';
import type { Db, Tx } from '../db';

export type Unit = 'pages' | 'minutes';
export const unitOf = (format: BookFormat): Unit => (format === 'AUDIO' ? 'minutes' : 'pages');

const day = (d: Date | null): IsoDate | null => (d ? fromDbDate(d) : null);

export interface ShelfRef {
  id: string;
  name: string;
}

export interface BookView {
  id: string;
  title: string;
  author: string;
  format: BookFormat;
  unit: Unit;
  length: number;
  genre: string;
  publishedYear: number | null;
  isbn: string;
  coverColor: CoverColor;
  shelves: ShelfRef[];
  createdAt: string;
  updatedAt: string;
}

type BookRow = {
  id: string;
  title: string;
  author: string;
  format: BookFormat;
  length: number;
  genre: string;
  publishedYear: number | null;
  isbn: string;
  coverColor: CoverColor;
  createdAt: Date;
  updatedAt: Date;
  shelves?: Array<{ shelf: { id: string; name: string } }>;
};

export function toBookView(b: BookRow): BookView {
  return {
    id: b.id,
    title: b.title,
    author: b.author,
    format: b.format,
    unit: unitOf(b.format),
    length: b.length,
    genre: b.genre,
    publishedYear: b.publishedYear,
    isbn: b.isbn,
    coverColor: b.coverColor,
    shelves: (b.shelves ?? [])
      .map((s) => ({ id: s.shelf.id, name: s.shelf.name }))
      .sort((x, y) => x.name.localeCompare(y.name)),
    createdAt: b.createdAt.toISOString(),
    updatedAt: b.updatedAt.toISOString(),
  };
}

export interface ReadView {
  id: string;
  bookId: string;
  status: ReadStatus;
  queuePosition: number | null;
  startedOn: IsoDate | null;
  finishedOn: IsoDate | null;
  abandonedOn: IsoDate | null;
  targetDate: IsoDate | null;
  rating: number | null;
  review: string;
  abandonReason: string;
  /** Furthest page (or minute) reached, replayed from the sessions. */
  position: number;
  percent: number;
  sessionCount: number;
  lastSessionOn: IsoDate | null;
  allowedActions: ReadAction[];
  createdAt: string;
}

export type ReadRow = {
  id: string;
  bookId: string;
  status: ReadStatus;
  queuePosition: number | null;
  startedOn: Date | null;
  finishedOn: Date | null;
  abandonedOn: Date | null;
  targetDate: Date | null;
  rating: number | null;
  review: string;
  abandonReason: string;
  createdAt: Date;
};

export function toReadView(r: ReadRow, rp: Replay, length: number): ReadView {
  return {
    id: r.id,
    bookId: r.bookId,
    status: r.status,
    queuePosition: r.queuePosition,
    startedOn: day(r.startedOn),
    finishedOn: day(r.finishedOn),
    abandonedOn: day(r.abandonedOn),
    targetDate: day(r.targetDate),
    rating: r.rating,
    review: r.review,
    abandonReason: r.abandonReason,
    position: rp.position,
    percent: percent(rp.position, length),
    sessionCount: rp.sessions.length,
    lastSessionOn: rp.lastDate,
    allowedActions: allowedActions(r.status),
    createdAt: r.createdAt.toISOString(),
  };
}

export interface SessionView {
  id: string;
  date: IsoDate;
  startPosition: number;
  endPosition: number;
  /** New pages (or minutes) this session added in the replay. */
  units: number;
  minutes: number | null;
  note: string;
  createdAt: string;
}

export function sessionViews(rp: Replay, notes: Map<string, string>): SessionView[] {
  return rp.sessions
    .map((s) => ({
      id: s.id,
      date: s.date,
      startPosition: s.startPosition,
      endPosition: s.endPosition,
      units: s.units,
      minutes: s.minutes,
      note: notes.get(s.id) ?? '',
      createdAt: s.createdAt.toISOString(),
    }))
    .reverse();
}

export interface ReadDetail extends ReadView {
  forecast: Forecast | null;
  sessions: SessionView[];
}

/** Forecast only makes sense while a read is under way. */
export function readForecast(r: ReadView, rp: Replay, length: number, today: IsoDate) {
  if (r.status !== 'READING' && r.status !== 'PAUSED') return null;
  return forecast({
    length,
    position: rp.position,
    startedOn: r.startedOn,
    today,
    unitsByDate: rp.unitsByDate,
    targetDate: r.targetDate,
  });
}

export interface NoteView {
  id: string;
  bookId: string;
  kind: NoteKind;
  page: number | null;
  text: string;
  createdAt: string;
  updatedAt: string;
}

export function toNoteView(n: {
  id: string;
  bookId: string;
  kind: NoteKind;
  page: number | null;
  text: string;
  createdAt: Date;
  updatedAt: Date;
}): NoteView {
  return {
    id: n.id,
    bookId: n.bookId,
    kind: n.kind,
    page: n.page,
    text: n.text,
    createdAt: n.createdAt.toISOString(),
    updatedAt: n.updatedAt.toISOString(),
  };
}

export interface LoadedSessions {
  inputs: Map<string, SessionInput[]>;
  notes: Map<string, string>;
}

/** All sessions of the given reads, grouped per read, ready for replay. */
export async function loadSessions(db: Db | Tx, readIds: string[]): Promise<LoadedSessions> {
  const inputs = new Map<string, SessionInput[]>(readIds.map((id) => [id, []]));
  const notes = new Map<string, string>();
  if (readIds.length === 0) return { inputs, notes };
  const rows = await db.readingSession.findMany({
    where: { readId: { in: readIds } },
    select: {
      id: true,
      readId: true,
      date: true,
      endPosition: true,
      minutes: true,
      note: true,
      createdAt: true,
    },
  });
  for (const r of rows) {
    inputs.get(r.readId)!.push({
      id: r.id,
      date: fromDbDate(r.date),
      endPosition: r.endPosition,
      minutes: r.minutes,
      createdAt: r.createdAt,
    });
    if (r.note) notes.set(r.id, r.note);
  }
  return { inputs, notes };
}

export function replayOf(loaded: LoadedSessions, readId: string): Replay {
  return replay(loaded.inputs.get(readId) ?? []);
}
