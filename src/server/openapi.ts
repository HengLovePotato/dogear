/**
 * OpenAPI 3.1 description of the REST API. Request bodies are generated from the same Zod schemas
 * the route handlers validate with, so the document can't drift from validation. Exported to
 * docs/openapi.yaml by `npm run openapi:export` and served at /api/v1/openapi.json.
 */
import { z } from 'zod';
import { READ_ACTIONS } from '@/domain/read-status';
import {
  BOOK_FORMATS,
  COVER_COLORS,
  CreateBookInput,
  GoalInput,
  LogSessionInput,
  LoginInput,
  NOTE_KINDS,
  NoteInput,
  QueueInput,
  READ_STATUS_VALUES,
  RegisterInput,
  SetBookShelvesInput,
  ShelfInput,
  StartReadInput,
  TransitionInput,
  UpdateBookInput,
  UpdateNoteInput,
  UpdateProfileInput,
  UpdateReadInput,
} from '@/lib/schemas';

type Json = Record<string, unknown>;

const input = (schema: z.ZodType): Json => {
  const { $schema: _ignored, ...rest } = z.toJSONSchema(schema, {
    io: 'input',
    unrepresentable: 'any',
  }) as Json;
  return rest;
};

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const str = { type: 'string' };
const int = { type: 'integer' };
const num = { type: 'number' };
const bool = { type: 'boolean' };
const uuid = { type: 'string', format: 'uuid' };
const date = { type: 'string', format: 'date' };
const dateTime = { type: 'string', format: 'date-time' };
const nullable = (s: Json) => ({ anyOf: [s, { type: 'null' }] });
const arr = (items: Json) => ({ type: 'array', items });
const obj = (properties: Json, required = Object.keys(properties)) => ({
  type: 'object',
  properties,
  required,
});
const enumOf = (values: readonly string[], description?: string) => ({
  type: 'string',
  enum: [...values],
  ...(description ? { description } : {}),
});

const bookRef = obj({ id: uuid, title: str, author: str, coverColor: enumOf(COVER_COLORS) });
const finishedEntry = obj({
  readId: uuid,
  bookId: uuid,
  title: str,
  author: str,
  coverColor: enumOf(COVER_COLORS),
  finishedOn: date,
  rating: nullable(int),
});
const goalPace = obj({
  year: int,
  targetBooks: int,
  finished: int,
  expected: num,
  difference: { ...num, description: 'finished − expected; positive means ahead' },
  state: enumOf(['COMPLETE', 'AHEAD', 'ON_PACE', 'BEHIND', 'MISSED', 'NOT_STARTED']),
  projected: nullable(int),
  remaining: int,
  perWeekNeeded: nullable(num),
  daysElapsed: int,
  daysInYear: int,
});
const streak = obj({
  current: int,
  longest: int,
  readToday: bool,
  longestEndedOn: nullable(date),
});

const schemas: Record<string, Json> = {
  RegisterInput: input(RegisterInput),
  LoginInput: input(LoginInput),
  UpdateProfileInput: input(UpdateProfileInput),
  CreateBookInput: input(CreateBookInput),
  UpdateBookInput: input(UpdateBookInput),
  StartReadInput: input(StartReadInput),
  TransitionInput: input(TransitionInput),
  UpdateReadInput: input(UpdateReadInput),
  LogSessionInput: input(LogSessionInput),
  QueueInput: input(QueueInput),
  ShelfInput: input(ShelfInput),
  SetBookShelvesInput: input(SetBookShelvesInput),
  NoteInput: input(NoteInput),
  UpdateNoteInput: input(UpdateNoteInput),
  GoalInput: input(GoalInput),
  Error: obj({
    error: obj(
      {
        code: {
          ...str,
          examples: ['VALIDATION_FAILED', 'NOT_AHEAD', 'INVALID_TRANSITION', 'OPEN_READ_EXISTS'],
        },
        message: str,
        details: { description: 'Field errors (422) or rule details (409/422).' },
      },
      ['code', 'message'],
    ),
  }),
  User: obj({
    id: uuid,
    email: { type: 'string', format: 'email' },
    name: str,
    timezone: { ...str, examples: ['Asia/Kuala_Lumpur'] },
    createdAt: dateTime,
  }),
  Book: obj({
    id: uuid,
    title: str,
    author: str,
    format: enumOf(BOOK_FORMATS),
    unit: enumOf(['pages', 'minutes'], 'pages for PRINT/EBOOK, minutes for AUDIO'),
    length: int,
    genre: str,
    publishedYear: nullable(int),
    isbn: str,
    coverColor: enumOf(COVER_COLORS),
    shelves: arr(obj({ id: uuid, name: str })),
    createdAt: dateTime,
    updatedAt: dateTime,
  }),
  Read: obj({
    id: uuid,
    bookId: uuid,
    status: enumOf(READ_STATUS_VALUES),
    queuePosition: nullable(int),
    startedOn: nullable(date),
    finishedOn: nullable(date),
    abandonedOn: nullable(date),
    targetDate: nullable(date),
    rating: nullable(int),
    review: str,
    abandonReason: str,
    position: { ...int, description: 'Furthest page/minute reached, replayed from sessions' },
    percent: num,
    sessionCount: int,
    lastSessionOn: nullable(date),
    allowedActions: arr(enumOf(READ_ACTIONS)),
    createdAt: dateTime,
  }),
  Forecast: obj({
    remaining: int,
    pacePerDay: num,
    windowDays: int,
    forecastDate: nullable(date),
    readToday: bool,
    target: nullable(
      obj({
        date,
        daysLeft: int,
        perDay: nullable(int),
        state: enumOf(['ON_TRACK', 'BEHIND', 'OVERDUE', 'DONE']),
      }),
    ),
  }),
  Session: obj({
    id: uuid,
    date,
    startPosition: int,
    endPosition: int,
    units: { ...int, description: 'New pages/minutes this session added' },
    minutes: nullable(int),
    note: str,
    createdAt: dateTime,
  }),
  ReadDetail: {
    allOf: [
      ref('Read'),
      obj({
        forecast: nullable(ref('Forecast')),
        sessions: arr(ref('Session')),
        book: ref('Book'),
      }),
    ],
  },
  ReadWithBook: {
    allOf: [ref('Read'), obj({ forecast: nullable(ref('Forecast')), book: ref('Book') })],
  },
  LibraryEntry: {
    allOf: [ref('Book'), obj({ read: nullable(ref('Read')), timesFinished: int })],
  },
  BookDetail: obj({
    book: ref('Book'),
    primary: nullable(ref('ReadDetail')),
    reads: arr(ref('Read')),
    timesFinished: int,
    notes: arr(ref('Note')),
  }),
  Note: obj({
    id: uuid,
    bookId: uuid,
    kind: enumOf(NOTE_KINDS),
    page: nullable(int),
    text: str,
    createdAt: dateTime,
    updatedAt: dateTime,
  }),
  Shelf: obj({ id: uuid, name: str, bookCount: int, createdAt: dateTime }),
  GoalReport: obj({
    year: int,
    today: date,
    goal: nullable(obj({ targetBooks: int, targetPages: nullable(int) })),
    pace: nullable(goalPace),
    pagesPace: nullable(goalPace),
    finishedCount: int,
    pagesRead: int,
    cumulative: arr(nullable(int)),
    finished: arr(finishedEntry),
  }),
  Today: obj({
    today: date,
    reading: arr(ref('ReadWithBook')),
    upNext: arr({ allOf: [ref('Read'), obj({ book: ref('Book') })] }),
    queueLength: int,
    streak,
    todayTotals: obj({ date, pages: int, audioMinutes: int }),
    last7: arr(obj({ date, pages: int, audioMinutes: int })),
    goal: nullable(goalPace),
    finishedThisYear: int,
    recentlyFinished: arr(finishedEntry),
  }),
  Stats: obj({
    today: date,
    year: int,
    books: int,
    pages: int,
    audioMinutes: int,
    readingDays: int,
    averageRating: nullable(num),
    medianDaysToFinish: nullable(num),
    pagesPerHour: nullable(int),
    months: arr(obj({ month: int, books: int, pages: int, audioMinutes: int })),
    genres: arr(obj({ genre: str, books: int })),
    formats: obj({ PRINT: int, EBOOK: int, AUDIO: int }),
    longestBook: nullable(obj({ title: str, length: int, format: enumOf(BOOK_FORMATS) })),
    bestMonth: nullable(int),
    streak,
    years: arr(int),
    topRated: arr({ allOf: [bookRef, obj({ readId: uuid, bookId: uuid, rating: int })] }),
  }),
};

const errorResponse = (description: string) => ({
  description,
  content: { 'application/json': { schema: ref('Error') } },
});
const ok = (schema: Json, description = 'OK') => ({
  description,
  content: { 'application/json': { schema } },
});
const body = (name: string) => ({
  required: true,
  content: { 'application/json': { schema: ref(name) } },
});
const pathParam = (name: string, schema: Json = uuid) => ({
  name,
  in: 'path',
  required: true,
  schema,
});

const common = {
  '401': errorResponse('Not signed in'),
  '404': errorResponse('Not found (or not yours)'),
};
const writes = {
  ...common,
  '415': errorResponse('Body is not application/json'),
  '422': errorResponse('Invalid input or a broken date/position rule'),
};

type Op = Json & { responses: Json };
const op = (summary: string, tag: string, extra: Partial<Op>): Op =>
  ({ summary, tags: [tag], responses: {}, ...extra }) as Op;

const paths: Record<string, Record<string, unknown>> = {
  '/auth/register': {
    post: op('Create an account and sign in', 'Auth', {
      security: [],
      requestBody: body('RegisterInput'),
      responses: {
        '201': ok(obj({ user: ref('User') }), 'Signed in; sets the session cookie'),
        '409': errorResponse('Email already registered'),
        '422': errorResponse('Invalid input'),
      },
    }),
  },
  '/auth/login': {
    post: op('Sign in', 'Auth', {
      security: [],
      requestBody: body('LoginInput'),
      responses: {
        '200': ok(obj({ user: ref('User') }), 'Signed in; sets the session cookie'),
        '401': errorResponse('Wrong email or password'),
        '429': errorResponse('Too many failed attempts'),
      },
    }),
  },
  '/auth/logout': {
    post: op('Sign out', 'Auth', {
      security: [],
      responses: { '204': { description: 'Signed out; clears the cookie' } },
    }),
  },
  '/me': {
    get: op('The signed-in user', 'Auth', {
      responses: { '200': ok(obj({ user: ref('User') })), ...common },
    }),
    patch: op('Update name or time zone', 'Auth', {
      requestBody: body('UpdateProfileInput'),
      responses: { '200': ok(obj({ user: ref('User') })), ...writes },
    }),
  },
  '/books': {
    get: op('List the library', 'Books', {
      parameters: [
        { name: 'status', in: 'query', schema: enumOf([...READ_STATUS_VALUES, 'NONE']) },
        { name: 'shelf', in: 'query', schema: uuid },
        { name: 'q', in: 'query', schema: str, description: 'Title or author contains' },
        { name: 'sort', in: 'query', schema: enumOf(['recent', 'title', 'author']) },
      ],
      responses: { '200': ok(obj({ books: arr(ref('LibraryEntry')) })), ...common },
    }),
    post: op('Add a book (queue it, start it, or record a finished read)', 'Books', {
      requestBody: body('CreateBookInput'),
      responses: { '201': ok(ref('BookDetail'), 'Created'), ...writes },
    }),
  },
  '/books/{bookId}': {
    parameters: [pathParam('bookId')],
    get: op('A book with its reads, current progress and notes', 'Books', {
      responses: { '200': ok(ref('BookDetail')), ...common },
    }),
    patch: op('Edit a book', 'Books', {
      requestBody: body('UpdateBookInput'),
      responses: {
        '200': ok(ref('BookDetail')),
        ...writes,
        '409': errorResponse('LENGTH_BELOW_PROGRESS or FORMAT_HAS_PROGRESS'),
      },
    }),
    delete: op('Delete a book and its history', 'Books', {
      responses: { '204': { description: 'Deleted' }, ...common },
    }),
  },
  '/books/{bookId}/reads': {
    parameters: [pathParam('bookId')],
    post: op('Start a new read-through ("read again") or queue the book', 'Reads', {
      requestBody: body('StartReadInput'),
      responses: {
        '201': ok(obj({ read: ref('ReadDetail') }), 'Created'),
        ...writes,
        '409': errorResponse('OPEN_READ_EXISTS'),
      },
    }),
  },
  '/books/{bookId}/shelves': {
    parameters: [pathParam('bookId')],
    put: op('Replace the shelves a book is on', 'Shelves', {
      requestBody: body('SetBookShelvesInput'),
      responses: { '200': ok(obj({ book: ref('Book') })), ...writes },
    }),
  },
  '/books/{bookId}/notes': {
    parameters: [pathParam('bookId')],
    get: op('Notes and quotes for a book', 'Notes', {
      responses: { '200': ok(obj({ notes: arr(ref('Note')) })), ...common },
    }),
    post: op('Add a note or quote', 'Notes', {
      requestBody: body('NoteInput'),
      responses: { '201': ok(obj({ note: ref('Note') }), 'Created'), ...writes },
    }),
  },
  '/notes/{noteId}': {
    parameters: [pathParam('noteId')],
    patch: op('Edit a note', 'Notes', {
      requestBody: body('UpdateNoteInput'),
      responses: { '200': ok(obj({ note: ref('Note') })), ...writes },
    }),
    delete: op('Delete a note', 'Notes', {
      responses: { '204': { description: 'Deleted' }, ...common },
    }),
  },
  '/reads': {
    get: op('Reads by status (default: reading and paused)', 'Reads', {
      parameters: [
        {
          name: 'status',
          in: 'query',
          schema: str,
          description: 'Comma-separated statuses, e.g. READING,PAUSED',
        },
      ],
      responses: { '200': ok(obj({ reads: arr(ref('ReadWithBook')) })), ...common },
    }),
  },
  '/reads/{readId}': {
    parameters: [pathParam('readId')],
    get: op('A read with forecast and sessions', 'Reads', {
      responses: { '200': ok(obj({ read: ref('ReadDetail') })), ...common },
    }),
    patch: op('Set a finish-by date, or rate/review a finished read', 'Reads', {
      requestBody: body('UpdateReadInput'),
      responses: {
        '200': ok(obj({ read: ref('ReadDetail') })),
        ...writes,
        '409': errorResponse('READ_CLOSED or RATING_NOT_ALLOWED'),
      },
    }),
    delete: op('Delete a read and its sessions', 'Reads', {
      responses: { '204': { description: 'Deleted' }, ...common },
    }),
  },
  '/reads/{readId}/transitions': {
    parameters: [pathParam('readId')],
    post: op('Move a read through its lifecycle', 'Reads', {
      description:
        'WANT_TO_READ → start → READING ⇄ pause/resume ⇄ PAUSED → finish | abandon; FINISHED/ABANDONED → reopen → READING. Finishing logs the remaining pages on the finish date unless logRemaining is false.',
      requestBody: body('TransitionInput'),
      responses: {
        '200': ok(obj({ read: ref('ReadDetail') })),
        ...writes,
        '409': errorResponse('INVALID_TRANSITION or OPEN_READ_EXISTS'),
      },
    }),
  },
  '/reads/{readId}/sessions': {
    parameters: [pathParam('readId')],
    get: op('Sessions of a read, newest first, with replayed units', 'Sessions', {
      responses: { '200': ok(obj({ sessions: arr(ref('Session')) })), ...common },
    }),
    post: op('Log a reading session', 'Sessions', {
      description:
        'Give endPosition ("I am on page 212") or amount ("I read 30 pages"). Starts a queued read and resumes a paused one. Rejected with NOT_AHEAD, PAST_END, FUTURE_DATE, BEFORE_START (422) or READ_CLOSED (409).',
      requestBody: body('LogSessionInput'),
      responses: {
        '201': ok(
          obj({ session: ref('Session'), read: ref('ReadDetail'), reachedEnd: bool }),
          'Logged',
        ),
        ...writes,
        '409': errorResponse('READ_CLOSED'),
      },
    }),
  },
  '/reading-sessions/{sessionId}': {
    parameters: [pathParam('sessionId')],
    delete: op('Delete a session (progress is replayed without it)', 'Sessions', {
      responses: { '200': ok(obj({ read: ref('ReadDetail') })), ...common },
    }),
  },
  '/queue': {
    get: op('The up-next queue', 'Reads', {
      responses: {
        '200': ok(obj({ queue: arr({ allOf: [ref('Read'), obj({ book: ref('Book') })] }) })),
        ...common,
      },
    }),
    put: op('Reorder the queue (send every queued read id, in order)', 'Reads', {
      requestBody: body('QueueInput'),
      responses: {
        '200': ok(obj({ queue: arr({ allOf: [ref('Read'), obj({ book: ref('Book') })] }) })),
        ...writes,
        '409': errorResponse('QUEUE_MISMATCH'),
      },
    }),
  },
  '/shelves': {
    get: op('Your shelves with book counts', 'Shelves', {
      responses: { '200': ok(obj({ shelves: arr(ref('Shelf')) })), ...common },
    }),
    post: op('Create a shelf', 'Shelves', {
      requestBody: body('ShelfInput'),
      responses: {
        '201': ok(obj({ shelf: ref('Shelf') }), 'Created'),
        ...writes,
        '409': errorResponse('SHELF_EXISTS'),
      },
    }),
  },
  '/shelves/{shelfId}': {
    parameters: [pathParam('shelfId')],
    patch: op('Rename a shelf', 'Shelves', {
      requestBody: body('ShelfInput'),
      responses: {
        '200': ok(obj({ shelf: ref('Shelf') })),
        ...writes,
        '409': errorResponse('SHELF_EXISTS'),
      },
    }),
    delete: op('Delete a shelf (books stay in the library)', 'Shelves', {
      responses: { '204': { description: 'Deleted' }, ...common },
    }),
  },
  '/goals/{year}': {
    parameters: [pathParam('year', { ...int, minimum: 2000, maximum: 2100 })],
    get: op('Goal progress for a year', 'Goals', {
      responses: { '200': ok(ref('GoalReport')), ...common },
    }),
    put: op('Set the goal for a year', 'Goals', {
      requestBody: body('GoalInput'),
      responses: { '200': ok(ref('GoalReport')), ...writes },
    }),
    delete: op('Remove the goal for a year', 'Goals', {
      responses: { '204': { description: 'Deleted' }, ...common },
    }),
  },
  '/today': {
    get: op('Today dashboard', 'Insights', {
      responses: { '200': ok(ref('Today')), ...common },
    }),
  },
  '/stats': {
    get: op('Year in reading', 'Insights', {
      parameters: [{ name: 'year', in: 'query', schema: { ...int, minimum: 2000, maximum: 2100 } }],
      responses: { '200': ok(ref('Stats')), ...common, '422': errorResponse('Invalid year') },
    }),
  },
  '/health': {
    get: op('Liveness and database check', 'Meta', {
      security: [],
      responses: {
        '200': ok(obj({ status: { ...str, const: 'ok' } })),
        '503': { description: 'Database unreachable' },
      },
    }),
  },
};

export function openApiDocument() {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Dogear API',
      version: '0.1.0',
      description:
        'REST API of Dogear, a reading tracker. Every endpoint except auth and health needs the session cookie set by /auth/login or /auth/register. Dates are the reader’s local dates (YYYY-MM-DD) in their time zone.',
      license: { name: 'MIT', identifier: 'MIT' },
    },
    servers: [{ url: '/api/v1' }],
    security: [{ sessionCookie: [] }],
    tags: [
      'Auth',
      'Books',
      'Reads',
      'Sessions',
      'Shelves',
      'Notes',
      'Goals',
      'Insights',
      'Meta',
    ].map((name) => ({ name })),
    paths,
    components: {
      securitySchemes: {
        sessionCookie: { type: 'apiKey', in: 'cookie', name: 'dogear_session' },
      },
      schemas,
    },
  };
}
