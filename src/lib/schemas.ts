/**
 * Request schemas shared by the route handlers (validation), the forms (client-side checks) and
 * the OpenAPI document (src/server/openapi.ts), so the three can't disagree.
 */
import { z } from 'zod';
import { isIsoDate, isValidTimeZone } from '@/domain/dates';
import { isValidIsbn, normalizeIsbn } from './isbn';

export const BOOK_FORMATS = ['PRINT', 'EBOOK', 'AUDIO'] as const;
export const COVER_COLORS = ['CLARET', 'FOREST', 'NAVY', 'OCHRE', 'PLUM', 'SLATE', 'TEAL'] as const;
export const READ_STATUS_VALUES = [
  'WANT_TO_READ',
  'READING',
  'PAUSED',
  'FINISHED',
  'ABANDONED',
] as const;
export const NOTE_KINDS = ['QUOTE', 'NOTE'] as const;

export const isoDate = z
  .string()
  .refine(isIsoDate, { message: 'Use a real date in YYYY-MM-DD format' })
  .meta({ format: 'date', examples: ['2027-01-01'] });

const timezone = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .refine(isValidTimeZone, { message: 'Unknown time zone' });

const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ message: 'Enter a valid email' }).max(254));
const name = z.string().trim().min(1, 'Enter your name').max(80);
const uuid = z.uuid();
const length = z.number().int().min(1, 'At least 1').max(100_000, 'At most 100,000');

export const RegisterInput = z.object({
  email,
  name,
  password: z.string().min(10, 'Use at least 10 characters').max(200),
  timezone: timezone.optional(),
});
export type RegisterInput = z.output<typeof RegisterInput>;

export const LoginInput = z.object({
  email,
  password: z.string().min(1, 'Enter your password').max(200),
});
export type LoginInput = z.output<typeof LoginInput>;

export const UpdateProfileInput = z
  .object({ name: name.optional(), timezone: timezone.optional() })
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });
export type UpdateProfileInput = z.output<typeof UpdateProfileInput>;

const isbn = z
  .string()
  .max(32)
  .transform(normalizeIsbn)
  .refine((v) => v === '' || isValidIsbn(v), { message: 'That ISBN’s check digit doesn’t match' });

const bookFields = {
  title: z.string().trim().min(1, 'Enter a title').max(300),
  author: z.string().trim().max(200).default(''),
  format: z.enum(BOOK_FORMATS).default('PRINT'),
  /** Pages, or minutes for audiobooks. */
  length,
  genre: z.string().trim().max(60).default(''),
  publishedYear: z.number().int().min(0).max(2100).nullable().default(null),
  isbn: isbn.default(''),
  coverColor: z.enum(COVER_COLORS).default('NAVY'),
};

export const CreateBookInput = z
  .object({
    ...bookFields,
    /** What to do with the new book: queue it, start it, record a finished read, or nothing. */
    status: z.enum(['WANT_TO_READ', 'READING', 'FINISHED', 'NONE']).default('WANT_TO_READ'),
    startedOn: isoDate.optional(),
    finishedOn: isoDate.optional(),
    rating: z.number().int().min(1).max(5).optional(),
    shelfIds: z.array(uuid).max(50).default([]),
  })
  .superRefine((v, ctx) => {
    if (v.status === 'FINISHED' && !v.finishedOn) {
      ctx.addIssue({ code: 'custom', path: ['finishedOn'], message: 'When did you finish it?' });
    }
    if (v.startedOn && v.finishedOn && v.startedOn > v.finishedOn) {
      ctx.addIssue({
        code: 'custom',
        path: ['finishedOn'],
        message: 'Finish on or after the start',
      });
    }
    if (v.rating !== undefined && v.status !== 'FINISHED') {
      ctx.addIssue({
        code: 'custom',
        path: ['rating'],
        message: 'Only finished books get a rating',
      });
    }
  });
export type CreateBookInput = z.output<typeof CreateBookInput>;

export const UpdateBookInput = z
  .object({
    title: bookFields.title.optional(),
    author: z.string().trim().max(200).optional(),
    format: z.enum(BOOK_FORMATS).optional(),
    length: length.optional(),
    genre: z.string().trim().max(60).optional(),
    publishedYear: z.number().int().min(0).max(2100).nullable().optional(),
    isbn: isbn.optional(),
    coverColor: z.enum(COVER_COLORS).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });
export type UpdateBookInput = z.output<typeof UpdateBookInput>;

export const StartReadInput = z.object({
  status: z.enum(['WANT_TO_READ', 'READING']).default('READING'),
  startedOn: isoDate.optional(),
});
export type StartReadInput = z.output<typeof StartReadInput>;

export const TransitionInput = z.discriminatedUnion('action', [
  z.object({ action: z.literal('start'), date: isoDate.optional() }),
  z.object({ action: z.literal('pause') }),
  z.object({ action: z.literal('resume') }),
  z.object({
    action: z.literal('finish'),
    date: isoDate.optional(),
    rating: z.number().int().min(1).max(5).nullable().optional(),
    review: z.string().trim().max(5000).optional(),
    /** Count any pages you haven't logged as read on the finish date (default true). */
    logRemaining: z.boolean().default(true),
  }),
  z.object({
    action: z.literal('abandon'),
    date: isoDate.optional(),
    reason: z.string().trim().max(500).default(''),
  }),
  z.object({ action: z.literal('reopen') }),
]);
export type TransitionInput = z.output<typeof TransitionInput>;

export const UpdateReadInput = z
  .object({
    targetDate: isoDate.nullable().optional(),
    rating: z.number().int().min(1).max(5).nullable().optional(),
    review: z.string().trim().max(5000).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });
export type UpdateReadInput = z.output<typeof UpdateReadInput>;

export const LogSessionInput = z
  .object({
    date: isoDate.optional(),
    /** "I'm on page 212" (or minute, for audiobooks). */
    endPosition: z.number().int().min(1).max(100_000).optional(),
    /** "I read 30 pages." */
    amount: z.number().int().min(1).max(100_000).optional(),
    minutes: z.number().int().min(1).max(1440).nullable().optional(),
    note: z.string().trim().max(500).default(''),
  })
  .refine((v) => (v.endPosition === undefined) !== (v.amount === undefined), {
    message: 'Give either the page you reached or how many pages you read',
    path: ['endPosition'],
  });
export type LogSessionInput = z.output<typeof LogSessionInput>;

export const QueueInput = z.object({ readIds: z.array(uuid).max(500) });
export type QueueInput = z.output<typeof QueueInput>;

export const ShelfInput = z.object({ name: z.string().trim().min(1, 'Name the shelf').max(40) });
export type ShelfInput = z.output<typeof ShelfInput>;

export const SetBookShelvesInput = z.object({ shelfIds: z.array(uuid).max(50) });
export type SetBookShelvesInput = z.output<typeof SetBookShelvesInput>;

export const NoteInput = z.object({
  kind: z.enum(NOTE_KINDS).default('NOTE'),
  page: z.number().int().min(1).max(100_000).nullable().default(null),
  text: z.string().trim().min(1, 'Write something').max(2000),
});
export type NoteInput = z.output<typeof NoteInput>;

export const UpdateNoteInput = z
  .object({
    kind: z.enum(NOTE_KINDS).optional(),
    page: z.number().int().min(1).max(100_000).nullable().optional(),
    text: z.string().trim().min(1, 'Write something').max(2000).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });
export type UpdateNoteInput = z.output<typeof UpdateNoteInput>;

export const GoalInput = z.object({
  targetBooks: z.number().int().min(1, 'At least 1 book').max(500),
  targetPages: z.number().int().min(1).max(1_000_000).nullable().default(null),
});
export type GoalInput = z.output<typeof GoalInput>;

export const BooksQuery = z.object({
  status: z.enum([...READ_STATUS_VALUES, 'NONE']).optional(),
  shelf: uuid.optional(),
  q: z.string().trim().max(100).optional(),
  sort: z.enum(['recent', 'title', 'author']).default('recent'),
});
export type BooksQuery = z.output<typeof BooksQuery>;

export const YearQuery = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
});

export const YearParam = z.coerce.number().int().min(2000).max(2100);
