/**
 * Demo data: two readers with about fourteen months of history, built relative to "today" in each
 * reader's time zone so the dashboard, streaks and goals always look lived-in.
 *
 *   demo@dogear.app / dogear-demo   Mei, Kuala Lumpur — a big library, three books on the go
 *   sam@dogear.app  / dogear-demo   Sam, London — a smaller library
 *
 * Re-running resets only these two accounts. Quotes come from public-domain books.
 *
 *   npm run db:seed
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { addDays, daysBetween, localDate, toUtcDate, type IsoDate } from '../src/domain/dates';
import { PrismaClient, type BookFormat, type CoverColor } from '../src/generated/prisma/client';
import { hashPassword } from '../src/server/auth/password';

export const DEMO_PASSWORD = 'dogear-demo';
export const DEMO_ACCOUNTS = [
  { email: 'demo@dogear.app', name: 'Mei', timezone: 'Asia/Kuala_Lumpur' },
  { email: 'sam@dogear.app', name: 'Sam', timezone: 'Europe/London' },
] as const;

/** Small deterministic PRNG (mulberry32) so every seed run looks the same for a given date. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface BookSpec {
  title: string;
  author: string;
  format: BookFormat;
  length: number;
  genre: string;
  year: number | null;
  color: CoverColor;
  isbn?: string;
  shelves?: string[];
}

type Plan =
  | { kind: 'finished'; start: number; finish: number; rating: number | null; review?: string }
  | { kind: 'reading'; start: number; position: number; target?: number; daily?: boolean }
  | { kind: 'paused'; start: number; position: number; lastDay: number }
  | { kind: 'abandoned'; start: number; stop: number; position: number; reason: string }
  | { kind: 'queued' };

interface Entry {
  book: BookSpec;
  plans: Plan[];
  notes?: Array<{ kind: 'QUOTE' | 'NOTE'; page: number | null; text: string }>;
}

const B = (
  title: string,
  author: string,
  format: BookFormat,
  length: number,
  genre: string,
  year: number | null,
  color: CoverColor,
  shelves: string[] = [],
): BookSpec => ({ title, author, format, length, genre, year, color, shelves });

/** Day offsets are relative to today (negative = in the past). */
function meiLibrary(): Entry[] {
  return [
    {
      book: {
        ...B('Middlemarch', 'George Eliot', 'PRINT', 880, 'Classics', 1871, 'FOREST', [
          'Classics',
          'Book club',
        ]),
        isbn: '9780141439549',
      },
      plans: [{ kind: 'reading', start: -24, position: 452, target: 30, daily: true }],
      notes: [
        {
          kind: 'QUOTE',
          page: 76,
          text: 'What do we live for, if it is not to make life less difficult to each other?',
        },
        {
          kind: 'NOTE',
          page: 230,
          text: 'Book club: bring up Dorothea and Lydgate as mirror images — both marry the wrong idea of a person.',
        },
        {
          kind: 'NOTE',
          page: null,
          text: 'Reading a chapter a night works far better than weekend binges with this one.',
        },
      ],
    },
    {
      book: B('Project Hail Mary', 'Andy Weir', 'AUDIO', 970, 'Science fiction', 2021, 'OCHRE', [
        'Sci-fi',
      ]),
      plans: [{ kind: 'reading', start: -8, position: 384 }],
      notes: [
        {
          kind: 'NOTE',
          page: 300,
          text: 'Narration is doing a lot of the heavy lifting in the best way.',
        },
      ],
    },
    {
      book: B('The Overstory', 'Richard Powers', 'EBOOK', 502, 'Literary fiction', 2018, 'TEAL'),
      plans: [{ kind: 'paused', start: -70, position: 188, lastDay: -41 }],
    },
    {
      book: B(
        'Infinite Jest',
        'David Foster Wallace',
        'PRINT',
        1079,
        'Literary fiction',
        1996,
        'SLATE',
      ),
      plans: [
        {
          kind: 'abandoned',
          start: -150,
          stop: -128,
          position: 214,
          reason: 'Not the right time — maybe next summer with a reading group.',
        },
      ],
    },
    {
      book: B('Piranesi', 'Susanna Clarke', 'PRINT', 272, 'Fantasy', 2020, 'NAVY', ['Favourites']),
      plans: [
        {
          kind: 'finished',
          start: -420,
          finish: -409,
          rating: 5,
          review: 'Strange and kind. Read it slowly.',
        },
        {
          kind: 'finished',
          start: -95,
          finish: -88,
          rating: 5,
          review: 'Even better the second time.',
        },
      ],
    },
    {
      book: B('Pride and Prejudice', 'Jane Austen', 'EBOOK', 432, 'Classics', 1813, 'CLARET', [
        'Classics',
        'Favourites',
      ]),
      plans: [{ kind: 'finished', start: -380, finish: -364, rating: 5 }],
      notes: [
        {
          kind: 'QUOTE',
          page: 1,
          text: 'It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.',
        },
      ],
    },
    {
      book: B(
        'The Left Hand of Darkness',
        'Ursula K. Le Guin',
        'PRINT',
        304,
        'Science fiction',
        1969,
        'SLATE',
        ['Sci-fi', 'Book club'],
      ),
      plans: [{ kind: 'finished', start: -350, finish: -336, rating: 4 }],
    },
    {
      book: B('Sapiens', 'Yuval Noah Harari', 'AUDIO', 915, 'History', 2011, 'OCHRE'),
      plans: [{ kind: 'finished', start: -335, finish: -312, rating: 3 }],
    },
    {
      book: B(
        'Klara and the Sun',
        'Kazuo Ishiguro',
        'PRINT',
        320,
        'Literary fiction',
        2021,
        'PLUM',
        ['Book club'],
      ),
      plans: [{ kind: 'finished', start: -310, finish: -298, rating: 4 }],
    },
    {
      book: B(
        'The Dispossessed',
        'Ursula K. Le Guin',
        'PRINT',
        387,
        'Science fiction',
        1974,
        'TEAL',
        ['Sci-fi'],
      ),
      plans: [{ kind: 'finished', start: -296, finish: -280, rating: 5 }],
    },
    {
      book: B('Atomic Habits', 'James Clear', 'EBOOK', 320, 'Self-help', 2018, 'CLARET'),
      plans: [{ kind: 'finished', start: -278, finish: -270, rating: 3 }],
    },
    {
      book: B('Frankenstein', 'Mary Shelley', 'PRINT', 280, 'Classics', 1818, 'SLATE', [
        'Classics',
      ]),
      plans: [{ kind: 'finished', start: -266, finish: -257, rating: 4 }],
    },
    {
      book: B('The Midnight Library', 'Matt Haig', 'AUDIO', 530, 'Literary fiction', 2020, 'NAVY'),
      plans: [{ kind: 'finished', start: -255, finish: -246, rating: 3 }],
    },
    {
      book: B(
        'A Psalm for the Wild-Built',
        'Becky Chambers',
        'EBOOK',
        160,
        'Science fiction',
        2021,
        'FOREST',
        ['Sci-fi', 'Favourites'],
      ),
      plans: [{ kind: 'finished', start: -244, finish: -241, rating: 5 }],
    },
    {
      book: B('Educated', 'Tara Westover', 'PRINT', 352, 'Memoir', 2018, 'OCHRE', ['Book club']),
      plans: [{ kind: 'finished', start: -238, finish: -226, rating: 4 }],
    },
    {
      book: B('The Name of the Wind', 'Patrick Rothfuss', 'PRINT', 662, 'Fantasy', 2007, 'CLARET'),
      plans: [{ kind: 'finished', start: -224, finish: -199, rating: 4 }],
    },
    {
      book: B(
        'Thinking, Fast and Slow',
        'Daniel Kahneman',
        'EBOOK',
        499,
        'Psychology',
        2011,
        'SLATE',
      ),
      plans: [{ kind: 'finished', start: -197, finish: -172, rating: 4 }],
    },
    {
      book: B('Jane Eyre', 'Charlotte Brontë', 'PRINT', 532, 'Classics', 1847, 'PLUM', [
        'Classics',
      ]),
      plans: [{ kind: 'finished', start: -170, finish: -152, rating: 5 }],
    },
    {
      book: B('The Hobbit', 'J. R. R. Tolkien', 'AUDIO', 662, 'Fantasy', 1937, 'FOREST'),
      plans: [{ kind: 'finished', start: -126, finish: -114, rating: 4 }],
    },
    {
      book: B(
        'Braiding Sweetgrass',
        'Robin Wall Kimmerer',
        'PRINT',
        391,
        'Nature',
        2013,
        'FOREST',
        ['Favourites'],
      ),
      plans: [{ kind: 'finished', start: -112, finish: -97, rating: 5 }],
    },
    {
      book: B(
        'Tomorrow, and Tomorrow, and Tomorrow',
        'Gabrielle Zevin',
        'EBOOK',
        416,
        'Literary fiction',
        2022,
        'TEAL',
        ['Book club'],
      ),
      plans: [{ kind: 'finished', start: -86, finish: -74, rating: 4 }],
    },
    {
      book: B('The Martian', 'Andy Weir', 'PRINT', 369, 'Science fiction', 2011, 'OCHRE', [
        'Sci-fi',
      ]),
      plans: [{ kind: 'finished', start: -72, finish: -64, rating: 4 }],
    },
    {
      book: B('Wuthering Heights', 'Emily Brontë', 'EBOOK', 384, 'Classics', 1847, 'SLATE', [
        'Classics',
      ]),
      plans: [{ kind: 'finished', start: -62, finish: -50, rating: 3 }],
    },
    {
      book: B('Four Thousand Weeks', 'Oliver Burkeman', 'AUDIO', 489, 'Self-help', 2021, 'NAVY'),
      plans: [{ kind: 'finished', start: -48, finish: -40, rating: 4 }],
    },
    {
      book: B('Circe', 'Madeline Miller', 'PRINT', 393, 'Fantasy', 2018, 'CLARET', ['Favourites']),
      plans: [{ kind: 'finished', start: -39, finish: -28, rating: 5 }],
    },
    {
      book: B(
        'Station Eleven',
        'Emily St. John Mandel',
        'PRINT',
        333,
        'Literary fiction',
        2014,
        'NAVY',
        ['Book club'],
      ),
      plans: [{ kind: 'queued' }],
    },
    {
      book: B(
        'The Remains of the Day',
        'Kazuo Ishiguro',
        'PRINT',
        258,
        'Literary fiction',
        1989,
        'PLUM',
      ),
      plans: [{ kind: 'queued' }],
    },
    {
      book: B('Dune', 'Frank Herbert', 'EBOOK', 688, 'Science fiction', 1965, 'OCHRE', ['Sci-fi']),
      plans: [{ kind: 'queued' }],
    },
    {
      book: B('Anna Karenina', 'Leo Tolstoy', 'PRINT', 864, 'Classics', 1878, 'CLARET', [
        'Classics',
      ]),
      plans: [{ kind: 'queued' }],
    },
    {
      book: B(
        'The Body Keeps the Score',
        'Bessel van der Kolk',
        'AUDIO',
        990,
        'Psychology',
        2014,
        'TEAL',
      ),
      plans: [{ kind: 'queued' }],
    },
  ];
}

function samLibrary(): Entry[] {
  return [
    {
      book: B(
        'The Count of Monte Cristo',
        'Alexandre Dumas',
        'EBOOK',
        1276,
        'Classics',
        1844,
        'NAVY',
      ),
      plans: [{ kind: 'reading', start: -30, position: 610, daily: true }],
    },
    {
      book: B('Hyperion', 'Dan Simmons', 'PRINT', 482, 'Science fiction', 1989, 'SLATE'),
      plans: [{ kind: 'finished', start: -60, finish: -36, rating: 4 }],
    },
    {
      book: B('Moby-Dick', 'Herman Melville', 'PRINT', 720, 'Classics', 1851, 'TEAL'),
      plans: [
        {
          kind: 'abandoned',
          start: -120,
          stop: -100,
          position: 260,
          reason: 'The whaling chapters lost me.',
        },
      ],
    },
    {
      book: B('Gideon the Ninth', 'Tamsyn Muir', 'AUDIO', 941, 'Fantasy', 2019, 'PLUM'),
      plans: [{ kind: 'finished', start: -95, finish: -70, rating: 5 }],
    },
    {
      book: B(
        'Leviathan Wakes',
        'James S. A. Corey',
        'PRINT',
        592,
        'Science fiction',
        2011,
        'OCHRE',
      ),
      plans: [{ kind: 'queued' }],
    },
  ];
}

interface SessionRow {
  date: IsoDate;
  endPosition: number;
  minutes: number | null;
}

/** Spreads `units` new pages/minutes over reading days between `from` and `to` (inclusive). */
function sessionsBetween(
  rand: () => number,
  from: IsoDate,
  to: IsoDate,
  startPos: number,
  endPos: number,
  format: BookFormat,
  everyDay = false,
): SessionRow[] {
  const span = daysBetween(from, to);
  const days: IsoDate[] = [];
  for (let i = 0; i <= span; i += 1) {
    const d = addDays(from, i);
    if (everyDay || i === 0 || i === span || rand() < 0.72) days.push(d);
  }
  const weights = days.map(() => 0.5 + rand());
  const total = weights.reduce((a, b) => a + b, 0);
  const units = endPos - startPos;
  const rows: SessionRow[] = [];
  let pos = startPos;
  let acc = 0;
  days.forEach((date, i) => {
    acc += weights[i]!;
    const next = i === days.length - 1 ? endPos : startPos + Math.round((units * acc) / total);
    if (next <= pos) return;
    const read = next - pos;
    const minutes =
      format === 'AUDIO'
        ? read
        : rand() < 0.75
          ? Math.max(5, Math.min(1440, Math.round(read * (1.1 + rand() * 0.6))))
          : null;
    rows.push({ date, endPosition: next, minutes });
    pos = next;
  });
  return rows;
}

async function seedReader(
  db: PrismaClient,
  account: (typeof DEMO_ACCOUNTS)[number],
  library: Entry[],
  today: IsoDate,
  passwordHash: string,
  seed: number,
) {
  const rand = rng(seed);
  const at = (offset: number) => addDays(today, offset);
  const user = await db.user.create({
    data: { email: account.email, name: account.name, timezone: account.timezone, passwordHash },
  });

  const shelfNames = [...new Set(library.flatMap((e) => e.book.shelves ?? []))];
  const shelves = new Map<string, string>();
  for (const name of shelfNames) {
    const s = await db.shelf.create({ data: { userId: user.id, name } });
    shelves.set(name, s.id);
  }

  let queue = 0;
  for (const entry of library) {
    const b = entry.book;
    const book = await db.book.create({
      data: {
        userId: user.id,
        title: b.title,
        author: b.author,
        format: b.format,
        length: b.length,
        genre: b.genre,
        publishedYear: b.year,
        isbn: b.isbn ?? '',
        coverColor: b.color,
      },
    });
    if (b.shelves?.length) {
      await db.bookShelf.createMany({
        data: b.shelves.map((n) => ({
          bookId: book.id,
          shelfId: shelves.get(n)!,
          userId: user.id,
        })),
      });
    }
    for (const plan of entry.plans) {
      let sessions: SessionRow[] = [];
      let data: Parameters<typeof db.read.create>[0]['data'];
      const base = { bookId: book.id, userId: user.id };
      switch (plan.kind) {
        case 'finished':
          sessions = sessionsBetween(rand, at(plan.start), at(plan.finish), 0, b.length, b.format);
          data = {
            ...base,
            status: 'FINISHED',
            startedOn: toUtcDate(at(plan.start)),
            finishedOn: toUtcDate(at(plan.finish)),
            rating: plan.rating,
            review: plan.review ?? '',
          };
          break;
        case 'reading':
          // Up to and including today, so the streak is alive and today has some reading.
          sessions = sessionsBetween(
            rand,
            at(plan.start),
            today,
            0,
            plan.position,
            b.format,
            plan.daily,
          );
          data = {
            ...base,
            status: 'READING',
            startedOn: toUtcDate(at(plan.start)),
            targetDate: plan.target ? toUtcDate(at(plan.target)) : null,
          };
          break;
        case 'paused':
          sessions = sessionsBetween(
            rand,
            at(plan.start),
            at(plan.lastDay),
            0,
            plan.position,
            b.format,
          );
          data = { ...base, status: 'PAUSED', startedOn: toUtcDate(at(plan.start)) };
          break;
        case 'abandoned':
          sessions = sessionsBetween(
            rand,
            at(plan.start),
            at(plan.stop),
            0,
            plan.position,
            b.format,
          );
          data = {
            ...base,
            status: 'ABANDONED',
            startedOn: toUtcDate(at(plan.start)),
            abandonedOn: toUtcDate(at(plan.stop)),
            abandonReason: plan.reason,
          };
          break;
        case 'queued':
          data = { ...base, status: 'WANT_TO_READ', queuePosition: queue++ };
          break;
      }
      const read = await db.read.create({ data });
      if (sessions.length) {
        await db.readingSession.createMany({
          data: sessions.map((s) => ({
            readId: read.id,
            date: toUtcDate(s.date),
            endPosition: s.endPosition,
            minutes: s.minutes,
          })),
        });
      }
    }
    for (const n of entry.notes ?? []) {
      await db.note.create({ data: { ...n, bookId: book.id, userId: user.id } });
    }
  }
  return user;
}

export async function seed(
  options: { databaseUrl?: string; now?: Date; log?: (m: string) => void } = {},
) {
  const databaseUrl = options.databaseUrl ?? process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is not set. Copy .env.example to .env first.');
  const log = options.log ?? console.info;
  const now = options.now ?? new Date();
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
  try {
    const passwordHash = await hashPassword(DEMO_PASSWORD);
    await db.user.deleteMany({ where: { email: { in: DEMO_ACCOUNTS.map((a) => a.email) } } });

    const [mei, sam] = DEMO_ACCOUNTS;
    const meiToday = localDate(now, mei.timezone);
    const meiUser = await seedReader(db, mei, meiLibrary(), meiToday, passwordHash, 20270101);
    const samToday = localDate(now, sam.timezone);
    const samUser = await seedReader(db, sam, samLibrary(), samToday, passwordHash, 42);

    const year = Number(meiToday.slice(0, 4));
    await db.goal.createMany({
      data: [
        { userId: meiUser.id, year, targetBooks: 30, targetPages: 9000 },
        { userId: meiUser.id, year: year - 1, targetBooks: 20 },
        { userId: samUser.id, year: Number(samToday.slice(0, 4)), targetBooks: 12 },
      ],
    });
    log(`Seeded ${DEMO_ACCOUNTS.map((a) => a.email).join(' and ')} (password: ${DEMO_PASSWORD}).`);
    return { mei: meiUser, sam: samUser };
  } finally {
    await db.$disconnect();
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  seed().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
