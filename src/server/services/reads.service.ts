/**
 * Read-throughs: the state machine, session logging and the "up next" queue.
 *
 * Every write that depends on a read's current state (a transition, a new session, deleting a
 * session) runs in a transaction that first locks the read row FOR UPDATE and its book FOR SHARE.
 * Two devices logging at once therefore replay one after the other instead of both computing
 * "pages read" from the same old position, and a concurrent book-length edit (which locks the book
 * FOR UPDATE) can't slip a shorter length underneath a session being saved.
 */
import { fromDbDate, localDate, toUtcDate, type IsoDate } from '@/domain/dates';
import { DomainError } from '@/domain/errors';
import { resolveEndPosition } from '@/domain/progress';
import {
  allowedActions,
  nextStatus,
  statusAfterLog,
  STATUS_LABELS,
  type ReadStatus,
} from '@/domain/read-status';
import type { Prisma } from '@/generated/prisma/client';
import type {
  LogSessionInput,
  QueueInput,
  StartReadInput,
  TransitionInput,
  UpdateReadInput,
} from '@/lib/schemas';
import { now } from '../clock';
import { prisma, type Db, type Tx } from '../db';
import { notFound } from '../http/errors';
import type { PublicUser } from './auth.service';
import { isUniqueViolation } from './auth.service';
import {
  loadSessions,
  readForecast,
  replayOf,
  sessionViews,
  toBookView,
  toReadView,
  type BookView,
  type ReadDetail,
  type ReadRow,
  type ReadView,
  type SessionView,
} from './views';

export const todayFor = (user: Pick<PublicUser, 'timezone'>): IsoDate =>
  localDate(now(), user.timezone);

type ReadWithBook = ReadRow & {
  userId: string;
  book: Parameters<typeof toBookView>[0];
};

const withBook = { book: { include: { shelves: { include: { shelf: true } } } } } as const;

export async function readDetail(
  db: Db | Tx,
  read: ReadWithBook,
  today: IsoDate,
): Promise<ReadDetail & { book: BookView }> {
  const loaded = await loadSessions(db, [read.id]);
  const rp = replayOf(loaded, read.id);
  const view = toReadView(read, rp, read.book.length);
  return {
    ...view,
    forecast: readForecast(view, rp, read.book.length, today),
    sessions: sessionViews(rp, loaded.notes),
    book: toBookView(read.book),
  };
}

/** Locks the read (FOR UPDATE) and its book (FOR SHARE), then loads them. 404 if not yours. */
async function lockRead(tx: Tx, userId: string, readId: string): Promise<ReadWithBook> {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT r.id FROM reads r JOIN books b ON b.id = r.book_id
     WHERE r.id = ${readId}::uuid AND r.user_id = ${userId}::uuid
       FOR UPDATE OF r FOR SHARE OF b`;
  if (rows.length === 0) throw notFound('Read');
  return tx.read.findUniqueOrThrow({ where: { id: readId }, include: withBook });
}

function assertNotFuture(date: IsoDate, today: IsoDate) {
  if (date > today) {
    throw new DomainError('FUTURE_DATE', 'That date is in the future', { date, today }, 422);
  }
}

/** Finishing or abandoning: not before the read began nor before the last session. */
function assertCloseDate(
  date: IsoDate,
  today: IsoDate,
  read: ReadRow,
  lastSession: IsoDate | null,
) {
  assertNotFuture(date, today);
  const started = read.startedOn ? fromDbDate(read.startedOn) : null;
  if (started && date < started) {
    throw new DomainError(
      'BEFORE_START',
      'That’s before you started this read',
      { startedOn: started },
      422,
    );
  }
  if (lastSession && date < lastSession) {
    throw new DomainError(
      'BEFORE_LAST_SESSION',
      'You logged a session after that date',
      { lastSessionOn: lastSession },
      422,
    );
  }
}

function openReadExists(): DomainError {
  return new DomainError(
    'OPEN_READ_EXISTS',
    'This book already has a read in progress or in your queue',
  );
}

async function nextQueuePosition(db: Db | Tx, userId: string): Promise<number> {
  const agg = await db.read.aggregate({
    where: { userId, status: 'WANT_TO_READ' },
    _max: { queuePosition: true },
  });
  return (agg._max.queuePosition ?? -1) + 1;
}

export async function getRead(user: PublicUser, readId: string) {
  const read = await prisma.read.findFirst({
    where: { id: readId, userId: user.id },
    include: withBook,
  });
  if (!read) throw notFound('Read');
  return readDetail(prisma, read, todayFor(user));
}

export async function listReads(user: PublicUser, statuses: ReadStatus[]) {
  const reads = await prisma.read.findMany({
    where: { userId: user.id, status: { in: statuses } },
    include: withBook,
    orderBy: [{ queuePosition: 'asc' }, { updatedAt: 'desc' }],
  });
  const loaded = await loadSessions(
    prisma,
    reads.map((r) => r.id),
  );
  const today = todayFor(user);
  return reads.map((r) => {
    const rp = replayOf(loaded, r.id);
    const view = toReadView(r, rp, r.book.length);
    return {
      ...view,
      forecast: readForecast(view, rp, r.book.length, today),
      book: toBookView(r.book),
      readToday: (rp.unitsByDate.get(today) ?? 0) > 0,
    };
  });
}

/** "Read again", or put a book back in the queue: a new read-through for a book you own. */
export async function startRead(user: PublicUser, bookId: string, input: StartReadInput) {
  const today = todayFor(user);
  const book = await prisma.book.findFirst({ where: { id: bookId, userId: user.id } });
  if (!book) throw notFound('Book');
  const startedOn = input.status === 'READING' ? (input.startedOn ?? today) : null;
  if (startedOn) assertNotFuture(startedOn, today);
  try {
    const read = await prisma.read.create({
      data: {
        bookId,
        userId: user.id,
        status: input.status,
        startedOn: startedOn ? toUtcDate(startedOn) : null,
        queuePosition:
          input.status === 'WANT_TO_READ' ? await nextQueuePosition(prisma, user.id) : null,
      },
      include: withBook,
    });
    return readDetail(prisma, read, today);
  } catch (error) {
    if (isUniqueViolation(error)) throw openReadExists();
    throw error;
  }
}

export async function transition(user: PublicUser, readId: string, input: TransitionInput) {
  const today = todayFor(user);
  try {
    return await prisma.$transaction(async (tx) => {
      const read = await lockRead(tx, user.id, readId);
      const to = nextStatus(read.status, input.action);
      if (!to) {
        throw new DomainError(
          'INVALID_TRANSITION',
          `You can’t ${input.action} a read that is “${STATUS_LABELS[read.status]}”`,
          { from: read.status, action: input.action, allowed: allowedActions(read.status) },
        );
      }
      const rp = replayOf(await loadSessions(tx, [read.id]), read.id);
      let data: Prisma.ReadUpdateInput = { status: to };

      switch (input.action) {
        case 'start': {
          const date = input.date ?? today;
          assertNotFuture(date, today);
          data = { ...data, startedOn: toUtcDate(date), queuePosition: null };
          break;
        }
        case 'pause':
        case 'resume':
          break;
        case 'finish': {
          const date = input.date ?? today;
          assertCloseDate(date, today, read, rp.lastDate);
          if (input.logRemaining && rp.position < read.book.length) {
            await tx.readingSession.create({
              data: { readId: read.id, date: toUtcDate(date), endPosition: read.book.length },
            });
          }
          data = {
            ...data,
            finishedOn: toUtcDate(date),
            rating: input.rating ?? null,
            review: input.review ?? read.review,
          };
          break;
        }
        case 'abandon': {
          const date = input.date ?? today;
          assertCloseDate(date, today, read, rp.lastDate);
          data = { ...data, abandonedOn: toUtcDate(date), abandonReason: input.reason };
          break;
        }
        case 'reopen':
          data = { ...data, finishedOn: null, abandonedOn: null, rating: null };
          break;
      }

      const updated = await tx.read.update({ where: { id: read.id }, data, include: withBook });
      return readDetail(tx, updated, today);
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw openReadExists();
    throw error;
  }
}

export async function updateRead(user: PublicUser, readId: string, input: UpdateReadInput) {
  const today = todayFor(user);
  return prisma.$transaction(async (tx) => {
    const read = await lockRead(tx, user.id, readId);
    if (input.targetDate !== undefined && input.targetDate !== null) {
      if (read.status === 'FINISHED' || read.status === 'ABANDONED') {
        throw new DomainError('READ_CLOSED', 'This read is already closed');
      }
      if (input.targetDate < today) {
        throw new DomainError('TARGET_IN_PAST', 'Pick today or a later date', { today }, 422);
      }
    }
    if ((input.rating !== undefined || input.review !== undefined) && read.status !== 'FINISHED') {
      throw new DomainError('RATING_NOT_ALLOWED', 'Only finished reads can be rated and reviewed');
    }
    const updated = await tx.read.update({
      where: { id: read.id },
      data: {
        ...(input.targetDate !== undefined
          ? { targetDate: input.targetDate ? toUtcDate(input.targetDate) : null }
          : {}),
        ...(input.rating !== undefined ? { rating: input.rating } : {}),
        ...(input.review !== undefined ? { review: input.review } : {}),
      },
      include: withBook,
    });
    return readDetail(tx, updated, today);
  });
}

export async function deleteRead(user: PublicUser, readId: string): Promise<void> {
  const { count } = await prisma.read.deleteMany({ where: { id: readId, userId: user.id } });
  if (count === 0) throw notFound('Read');
}

export interface LoggedSession {
  session: SessionView;
  read: ReadDetail & { book: BookView };
  /** True once the furthest position equals the book's length: time to finish it. */
  reachedEnd: boolean;
}

export async function logSession(
  user: PublicUser,
  readId: string,
  input: LogSessionInput,
): Promise<LoggedSession> {
  const today = todayFor(user);
  return prisma.$transaction(async (tx) => {
    const read = await lockRead(tx, user.id, readId);
    if (!statusAfterLog(read.status)) {
      throw new DomainError(
        'READ_CLOSED',
        'This read is closed. Reopen it or start a new read to log more.',
        { status: read.status },
      );
    }
    const date = input.date ?? today;
    assertNotFuture(date, today);
    const started = read.startedOn ? fromDbDate(read.startedOn) : null;
    if (started && date < started) {
      throw new DomainError(
        'BEFORE_START',
        'That’s before you started this read',
        { startedOn: started },
        422,
      );
    }

    const loaded = await loadSessions(tx, [read.id]);
    const resolved = resolveEndPosition(
      input.endPosition !== undefined
        ? { endPosition: input.endPosition }
        : { amount: input.amount! },
      loaded.inputs.get(read.id)!,
      date,
      read.book.length,
    );
    if (!resolved.ok) {
      const unit = read.book.format === 'AUDIO' ? 'minute' : 'page';
      throw resolved.reason === 'PAST_END'
        ? new DomainError(
            'PAST_END',
            `This book ends at ${unit} ${read.book.length}`,
            { length: read.book.length, position: resolved.position },
            422,
          )
        : new DomainError(
            'NOT_AHEAD',
            `You were already at ${unit} ${resolved.position} by then`,
            { position: resolved.position },
            422,
          );
    }

    const created = await tx.readingSession.create({
      data: {
        readId: read.id,
        date: toUtcDate(date),
        endPosition: resolved.endPosition,
        minutes: input.minutes ?? null,
        note: input.note,
      },
    });
    if (read.status !== 'READING') {
      await tx.read.update({
        where: { id: read.id },
        data: {
          status: 'READING',
          startedOn: read.startedOn ?? toUtcDate(date),
          queuePosition: null,
        },
      });
    }
    const fresh = await tx.read.findUniqueOrThrow({ where: { id: read.id }, include: withBook });
    const detail = await readDetail(tx, fresh, today);
    return {
      session: detail.sessions.find((s) => s.id === created.id)!,
      read: detail,
      reachedEnd: detail.position >= read.book.length,
    };
  });
}

export async function deleteSession(user: PublicUser, sessionId: string) {
  const today = todayFor(user);
  return prisma.$transaction(async (tx) => {
    const owned = await tx.readingSession.findFirst({
      where: { id: sessionId, read: { userId: user.id } },
      select: { readId: true },
    });
    if (!owned) throw notFound('Session');
    await lockRead(tx, user.id, owned.readId);
    await tx.readingSession.delete({ where: { id: sessionId } });
    const fresh = await tx.read.findUniqueOrThrow({
      where: { id: owned.readId },
      include: withBook,
    });
    return readDetail(tx, fresh, today);
  });
}

export interface QueueEntry extends ReadView {
  book: BookView;
}

export async function getQueue(user: PublicUser): Promise<QueueEntry[]> {
  const reads = await prisma.read.findMany({
    where: { userId: user.id, status: 'WANT_TO_READ' },
    include: withBook,
    orderBy: [{ queuePosition: 'asc' }, { createdAt: 'asc' }],
  });
  const loaded = await loadSessions(prisma, []);
  return reads.map((r) => ({
    ...toReadView(r, replayOf(loaded, r.id), r.book.length),
    book: toBookView(r.book),
  }));
}

/** Reorders the whole queue. The ids must be exactly the reads currently in it. */
export async function setQueue(user: PublicUser, input: QueueInput): Promise<QueueEntry[]> {
  await prisma.$transaction(async (tx) => {
    // Lock the user's queued reads so two reorders (or a reorder and a start) don't interleave.
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM reads WHERE user_id = ${user.id}::uuid AND status = 'WANT_TO_READ'
         FOR UPDATE`;
    const current = new Set(rows.map((r) => r.id));
    const wanted = new Set(input.readIds);
    const same =
      current.size === wanted.size &&
      wanted.size === input.readIds.length &&
      input.readIds.every((id) => current.has(id));
    if (!same) {
      throw new DomainError('QUEUE_MISMATCH', 'Your queue changed. Reload and try again.', {
        expected: [...current].sort(),
      });
    }
    for (const [i, id] of input.readIds.entries()) {
      await tx.read.update({ where: { id }, data: { queuePosition: i } });
    }
  });
  return getQueue(user);
}

export { nextQueuePosition, withBook };
