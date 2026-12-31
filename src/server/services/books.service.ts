/**
 * The library: books, their shelves and notes. A book's reading history lives in reads.service.ts.
 */
import { toUtcDate } from '@/domain/dates';
import { DomainError } from '@/domain/errors';
import { isOpen } from '@/domain/read-status';
import type { Prisma } from '@/generated/prisma/client';
import type {
  BooksQuery,
  CreateBookInput,
  NoteInput,
  SetBookShelvesInput,
  ShelfInput,
  UpdateBookInput,
  UpdateNoteInput,
} from '@/lib/schemas';
import { prisma, type Tx } from '../db';
import { notFound } from '../http/errors';
import { isUniqueViolation, type PublicUser } from './auth.service';
import { nextQueuePosition, readDetail, todayFor } from './reads.service';
import {
  loadSessions,
  replayOf,
  toBookView,
  toNoteView,
  toReadView,
  type BookView,
  type ReadView,
} from './views';

const shelfInclude = { shelves: { include: { shelf: true } } } as const;

export interface LibraryEntry extends BookView {
  /** The open read if there is one, otherwise the most recent read. */
  read: ReadView | null;
  timesFinished: number;
}

function pickRead<R extends { status: Parameters<typeof isOpen>[0]; createdAt: Date }>(
  reads: R[],
): R | null {
  return reads.find((r) => isOpen(r.status)) ?? reads[0] ?? null;
}

export async function listBooks(user: PublicUser, query: BooksQuery): Promise<LibraryEntry[]> {
  const where: Prisma.BookWhereInput = { userId: user.id };
  if (query.q) {
    where.OR = [
      { title: { contains: query.q, mode: 'insensitive' } },
      { author: { contains: query.q, mode: 'insensitive' } },
    ];
  }
  if (query.shelf) where.shelves = { some: { shelfId: query.shelf } };
  const orderBy: Prisma.BookOrderByWithRelationInput[] =
    query.sort === 'title'
      ? [{ title: 'asc' }]
      : query.sort === 'author'
        ? [{ author: 'asc' }, { title: 'asc' }]
        : [{ updatedAt: 'desc' }];

  const books = await prisma.book.findMany({
    where,
    include: { ...shelfInclude, reads: { orderBy: { createdAt: 'desc' } } },
    orderBy,
  });
  const shown = books.map((b) => pickRead(b.reads));
  const loaded = await loadSessions(
    prisma,
    shown.filter((r) => r !== null).map((r) => r.id),
  );
  const entries = books.map((b, i) => {
    const r = shown[i] ?? null;
    return {
      ...toBookView(b),
      read: r ? toReadView(r, replayOf(loaded, r.id), b.length) : null,
      timesFinished: b.reads.filter((x) => x.status === 'FINISHED').length,
    };
  });
  if (query.sort === 'recent') {
    // Most recent activity first: the last session, else when the book was added or edited.
    const activity = (e: LibraryEntry) => e.read?.lastSessionOn ?? e.updatedAt.slice(0, 10);
    entries.sort(
      (a, b) => activity(b).localeCompare(activity(a)) || b.updatedAt.localeCompare(a.updatedAt),
    );
  }
  if (!query.status) return entries;
  return entries.filter((e) =>
    query.status === 'NONE' ? e.read === null : e.read?.status === query.status,
  );
}

async function ownedBook(userId: string, bookId: string) {
  const book = await prisma.book.findFirst({ where: { id: bookId, userId } });
  if (!book) throw notFound('Book');
  return book;
}

async function assertShelvesOwned(db: Tx | typeof prisma, userId: string, shelfIds: string[]) {
  if (shelfIds.length === 0) return;
  const unique = [...new Set(shelfIds)];
  const count = await db.shelf.count({ where: { userId, id: { in: unique } } });
  if (count !== unique.length) throw notFound('Shelf');
}

export async function getBook(user: PublicUser, bookId: string) {
  const book = await prisma.book.findFirst({
    where: { id: bookId, userId: user.id },
    include: {
      ...shelfInclude,
      reads: { orderBy: { createdAt: 'desc' } },
      notes: { orderBy: [{ page: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }] },
    },
  });
  if (!book) throw notFound('Book');
  const today = todayFor(user);
  const loaded = await loadSessions(
    prisma,
    book.reads.map((r) => r.id),
  );
  const primary = pickRead(book.reads);
  const primaryDetail = primary ? await readDetail(prisma, { ...primary, book }, today) : null;
  return {
    book: toBookView(book),
    primary: primaryDetail,
    reads: book.reads.map((r) => toReadView(r, replayOf(loaded, r.id), book.length)),
    timesFinished: book.reads.filter((r) => r.status === 'FINISHED').length,
    notes: book.notes.map(toNoteView),
  };
}

export async function createBook(user: PublicUser, input: CreateBookInput) {
  const today = todayFor(user);
  const future = [input.startedOn, input.finishedOn].find((d) => d && d > today);
  if (future) {
    throw new DomainError(
      'FUTURE_DATE',
      'That date is in the future',
      { date: future, today },
      422,
    );
  }
  const book = await prisma.$transaction(async (tx) => {
    await assertShelvesOwned(tx, user.id, input.shelfIds);
    const created = await tx.book.create({
      data: {
        userId: user.id,
        title: input.title,
        author: input.author,
        format: input.format,
        length: input.length,
        genre: input.genre,
        publishedYear: input.publishedYear,
        isbn: input.isbn,
        coverColor: input.coverColor,
      },
    });
    await tx.bookShelf.createMany({
      data: [...new Set(input.shelfIds)].map((shelfId) => ({
        bookId: created.id,
        shelfId,
        userId: user.id,
      })),
    });
    if (input.status === 'WANT_TO_READ') {
      await tx.read.create({
        data: {
          bookId: created.id,
          userId: user.id,
          status: 'WANT_TO_READ',
          queuePosition: await nextQueuePosition(tx, user.id),
        },
      });
    } else if (input.status === 'READING') {
      await tx.read.create({
        data: {
          bookId: created.id,
          userId: user.id,
          status: 'READING',
          startedOn: toUtcDate(input.startedOn ?? today),
        },
      });
    } else if (input.status === 'FINISHED') {
      // A book read before you used Dogear: one session covers the whole book on the finish date.
      const finishedOn = toUtcDate(input.finishedOn!);
      await tx.read.create({
        data: {
          bookId: created.id,
          userId: user.id,
          status: 'FINISHED',
          startedOn: toUtcDate(input.startedOn ?? input.finishedOn!),
          finishedOn,
          rating: input.rating ?? null,
          sessions: { create: { date: finishedOn, endPosition: input.length } },
        },
      });
    }
    return created;
  });
  return getBook(user, book.id);
}

export async function updateBook(user: PublicUser, bookId: string, input: UpdateBookInput) {
  await prisma.$transaction(async (tx) => {
    // FOR UPDATE here conflicts with the FOR SHARE taken while a session is saved.
    const rows = await tx.$queryRaw<Array<{ id: string; format: string }>>`
      SELECT id, format::text AS format FROM books
       WHERE id = ${bookId}::uuid AND user_id = ${user.id}::uuid FOR UPDATE`;
    const locked = rows[0];
    if (!locked) throw notFound('Book');

    const progress = await tx.readingSession.aggregate({
      where: { read: { bookId } },
      _max: { endPosition: true },
      _count: true,
    });
    const furthest = progress._max.endPosition ?? 0;
    if (input.length !== undefined && input.length < furthest) {
      throw new DomainError(
        'LENGTH_BELOW_PROGRESS',
        `You’ve logged up to ${furthest} already; the length can’t be shorter`,
        { furthest },
      );
    }
    if (
      input.format !== undefined &&
      progress._count > 0 &&
      (input.format === 'AUDIO') !== (locked.format === 'AUDIO')
    ) {
      throw new DomainError(
        'FORMAT_HAS_PROGRESS',
        'Sessions are logged in pages (or minutes); switching between audio and pages would mix units. Add it as a separate book instead.',
      );
    }
    await tx.book.update({ where: { id: bookId }, data: input });
  });
  return getBook(user, bookId);
}

export async function deleteBook(user: PublicUser, bookId: string): Promise<void> {
  const { count } = await prisma.book.deleteMany({ where: { id: bookId, userId: user.id } });
  if (count === 0) throw notFound('Book');
}

export async function setBookShelves(user: PublicUser, bookId: string, input: SetBookShelvesInput) {
  await ownedBook(user.id, bookId);
  const ids = [...new Set(input.shelfIds)];
  await prisma.$transaction(async (tx) => {
    await assertShelvesOwned(tx, user.id, ids);
    await tx.bookShelf.deleteMany({ where: { bookId, shelfId: { notIn: ids } } });
    await tx.bookShelf.createMany({
      data: ids.map((shelfId) => ({ bookId, shelfId, userId: user.id })),
      skipDuplicates: true,
    });
  });
  const book = await prisma.book.findUniqueOrThrow({
    where: { id: bookId },
    include: shelfInclude,
  });
  return toBookView(book);
}

// Shelves -----------------------------------------------------------------------------------

export interface ShelfView {
  id: string;
  name: string;
  bookCount: number;
  createdAt: string;
}

function shelfExists(name: string) {
  return new DomainError('SHELF_EXISTS', `You already have a shelf called “${name}”`);
}

export async function listShelves(user: PublicUser): Promise<ShelfView[]> {
  const shelves = await prisma.shelf.findMany({
    where: { userId: user.id },
    include: { _count: { select: { books: true } } },
    orderBy: { name: 'asc' },
  });
  return shelves.map((s) => ({
    id: s.id,
    name: s.name,
    bookCount: s._count.books,
    createdAt: s.createdAt.toISOString(),
  }));
}

export async function createShelf(user: PublicUser, input: ShelfInput): Promise<ShelfView> {
  try {
    const s = await prisma.shelf.create({ data: { userId: user.id, name: input.name } });
    return { id: s.id, name: s.name, bookCount: 0, createdAt: s.createdAt.toISOString() };
  } catch (error) {
    if (isUniqueViolation(error)) throw shelfExists(input.name);
    throw error;
  }
}

export async function renameShelf(user: PublicUser, shelfId: string, input: ShelfInput) {
  const shelf = await prisma.shelf.findFirst({ where: { id: shelfId, userId: user.id } });
  if (!shelf) throw notFound('Shelf');
  try {
    await prisma.shelf.update({ where: { id: shelfId }, data: { name: input.name } });
  } catch (error) {
    if (isUniqueViolation(error)) throw shelfExists(input.name);
    throw error;
  }
  return (await listShelves(user)).find((s) => s.id === shelfId)!;
}

export async function deleteShelf(user: PublicUser, shelfId: string): Promise<void> {
  const { count } = await prisma.shelf.deleteMany({ where: { id: shelfId, userId: user.id } });
  if (count === 0) throw notFound('Shelf');
}

// Notes -------------------------------------------------------------------------------------

function assertPageWithin(page: number | null | undefined, length: number) {
  if (page != null && page > length) {
    throw new DomainError('NOTE_PAST_END', `This book ends at ${length}`, { length }, 422);
  }
}

export async function listNotes(user: PublicUser, bookId: string) {
  await ownedBook(user.id, bookId);
  const notes = await prisma.note.findMany({
    where: { bookId },
    orderBy: [{ page: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
  });
  return notes.map(toNoteView);
}

export async function createNote(user: PublicUser, bookId: string, input: NoteInput) {
  const book = await ownedBook(user.id, bookId);
  assertPageWithin(input.page, book.length);
  const note = await prisma.note.create({ data: { ...input, bookId, userId: user.id } });
  return toNoteView(note);
}

export async function updateNote(user: PublicUser, noteId: string, input: UpdateNoteInput) {
  const note = await prisma.note.findFirst({
    where: { id: noteId, userId: user.id },
    include: { book: true },
  });
  if (!note) throw notFound('Note');
  assertPageWithin(input.page, note.book.length);
  return toNoteView(await prisma.note.update({ where: { id: noteId }, data: input }));
}

export async function deleteNote(user: PublicUser, noteId: string): Promise<void> {
  const { count } = await prisma.note.deleteMany({ where: { id: noteId, userId: user.id } });
  if (count === 0) throw notFound('Note');
}
