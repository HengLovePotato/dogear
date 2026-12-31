import { GET as listRoute, POST as createRoute } from '@/app/api/v1/books/route';
import {
  DELETE as deleteRoute,
  GET as getRoute,
  PATCH as patchRoute,
} from '@/app/api/v1/books/[bookId]/route';
import { PUT as setShelvesRoute } from '@/app/api/v1/books/[bookId]/shelves/route';
import { POST as createShelfRoute } from '@/app/api/v1/shelves/route';
import { prisma } from '@/server/db';
import { addBook, logSession, readingBook } from './api-helpers';
import { call, resetDatabase, signUp } from './helpers';

beforeEach(() => resetDatabase());
afterAll(() => prisma.$disconnect());

describe('books', () => {
  it('adds a book to the queue by default, at the end', async () => {
    const { cookie } = await signUp();
    const a = await addBook(cookie, { title: 'Piranesi', author: 'Susanna Clarke', length: 272 });
    const b = await addBook(cookie);
    expect(a.book).toMatchObject({
      title: 'Piranesi',
      format: 'PRINT',
      unit: 'pages',
      length: 272,
    });
    expect(a.primary).toMatchObject({ status: 'WANT_TO_READ', queuePosition: 0, position: 0 });
    expect(b.primary.queuePosition).toBe(1);
  });

  it('starts a book now, or records one finished before', async () => {
    const { cookie } = await signUp();
    const reading = await addBook(cookie, { status: 'READING' });
    expect(reading.primary).toMatchObject({ status: 'READING', startedOn: '2027-01-15' });
    expect(reading.primary.forecast).toMatchObject({ remaining: 300, forecastDate: null });

    const done = await addBook(cookie, {
      status: 'FINISHED',
      length: 412,
      startedOn: '2026-11-01',
      finishedOn: '2026-11-20',
      rating: 5,
      format: 'EBOOK',
    });
    expect(done.primary).toMatchObject({
      status: 'FINISHED',
      finishedOn: '2026-11-20',
      rating: 5,
      position: 412,
      percent: 100,
    });
    expect(done.primary.sessions).toHaveLength(1);
    expect(done.primary.sessions[0]).toMatchObject({ date: '2026-11-20', units: 412 });

    const none = await addBook(cookie, { status: 'NONE' });
    expect(none.primary).toBeNull();
  });

  it('validates input: lengths, ISBN check digits, dates and ratings', async () => {
    const { cookie } = await signUp();
    const bad = await call(createRoute, {
      method: 'POST',
      cookie,
      body: { title: ' ', length: 0, isbn: '978-0-306-40615-8', rating: 4, publishedYear: 3000 },
    });
    expect(bad.status).toBe(422);
    expect(Object.keys(bad.body.error.details.fieldErrors).sort()).toEqual([
      'isbn',
      'length',
      'publishedYear',
      'rating',
      'title',
    ]);
    const isbn = await addBook(cookie, { isbn: '978-0-306-40615-7' });
    expect(isbn.book).toMatchObject({ isbn: '9780306406157' });
    const tenDigit = await addBook(cookie, { isbn: '0-8044-2957-X' });
    expect(tenDigit.book.isbn).toBe('080442957X');

    const finishedNoDate = await call(createRoute, {
      method: 'POST',
      cookie,
      body: { title: 'X', length: 10, status: 'FINISHED' },
    });
    expect(finishedNoDate.body.error.details.fieldErrors.finishedOn).toBeDefined();
    const future = await call(createRoute, {
      method: 'POST',
      cookie,
      body: { title: 'X', length: 10, status: 'READING', startedOn: '2027-01-16' },
    });
    expect(future.status).toBe(422);
    expect(future.body.error.code).toBe('FUTURE_DATE');
  });

  it('lists the library with status, shelf and text filters', async () => {
    const { cookie } = await signUp();
    const shelf = await call(createShelfRoute, {
      method: 'POST',
      cookie,
      body: { name: 'Book club' },
    });
    const queued = await addBook(cookie, {
      title: 'The Left Hand of Darkness',
      author: 'Ursula K. Le Guin',
      shelfIds: [shelf.body.shelf.id],
    });
    await readingBook(cookie, { title: 'Middlemarch', author: 'George Eliot' });
    await addBook(cookie, { title: 'Untracked', status: 'NONE' });

    const all = await call(listRoute, { cookie, url: '/api/v1/books' });
    expect(all.body.books).toHaveLength(3);
    const reading = await call(listRoute, { cookie, url: '/api/v1/books?status=READING' });
    expect(reading.body.books.map((b: any) => b.title)).toEqual(['Middlemarch']);
    const none = await call(listRoute, { cookie, url: '/api/v1/books?status=NONE' });
    expect(none.body.books.map((b: any) => b.title)).toEqual(['Untracked']);
    const byShelf = await call(listRoute, {
      cookie,
      url: `/api/v1/books?shelf=${shelf.body.shelf.id}`,
    });
    expect(byShelf.body.books.map((b: any) => b.id)).toEqual([queued.book.id]);
    expect(byShelf.body.books[0].shelves).toEqual([{ id: shelf.body.shelf.id, name: 'Book club' }]);
    const search = await call(listRoute, { cookie, url: '/api/v1/books?q=le%20guin&sort=title' });
    expect(search.body.books.map((b: any) => b.title)).toEqual(['The Left Hand of Darkness']);
    const badQuery = await call(listRoute, { cookie, url: '/api/v1/books?status=LOST' });
    expect(badQuery.status).toBe(422);
  });

  it('keeps books private to their owner', async () => {
    const owner = await signUp('Owner');
    const other = await signUp('Other');
    const { book } = await addBook(owner.cookie);
    const params = { bookId: book.id };
    expect((await call(getRoute, { cookie: other.cookie, params })).status).toBe(404);
    expect(
      (
        await call(patchRoute, {
          method: 'PATCH',
          cookie: other.cookie,
          params,
          body: { title: 'Mine' },
        })
      ).status,
    ).toBe(404);
    expect(
      (await call(deleteRoute, { method: 'DELETE', cookie: other.cookie, params })).status,
    ).toBe(404);
    expect(
      (await call(getRoute, { cookie: owner.cookie, params: { bookId: 'not-a-uuid' } })).status,
    ).toBe(404);
    const list = await call(listRoute, { cookie: other.cookie, url: '/api/v1/books' });
    expect(list.body.books).toEqual([]);
  });

  it('refuses a length shorter than logged progress, or switching audio and pages after logging', async () => {
    const { cookie } = await signUp();
    const { bookId, readId } = await readingBook(cookie);
    await logSession(cookie, readId, { endPosition: 120, date: '2027-01-10' });
    const params = { bookId };

    const short = await call(patchRoute, {
      method: 'PATCH',
      cookie,
      params,
      body: { length: 119 },
    });
    expect(short.status).toBe(409);
    expect(short.body.error).toMatchObject({
      code: 'LENGTH_BELOW_PROGRESS',
      details: { furthest: 120 },
    });
    const exact = await call(patchRoute, {
      method: 'PATCH',
      cookie,
      params,
      body: { length: 120 },
    });
    expect(exact.status).toBe(200);
    expect(exact.body.primary).toMatchObject({ position: 120, percent: 100 });

    const audio = await call(patchRoute, {
      method: 'PATCH',
      cookie,
      params,
      body: { format: 'AUDIO' },
    });
    expect(audio.body.error.code).toBe('FORMAT_HAS_PROGRESS');
    const ebook = await call(patchRoute, {
      method: 'PATCH',
      cookie,
      params,
      body: { format: 'EBOOK', title: 'Renamed', coverColor: 'TEAL' },
    });
    expect(ebook.body.book).toMatchObject({
      format: 'EBOOK',
      title: 'Renamed',
      coverColor: 'TEAL',
    });
  });

  it('deletes a book with all of its reads, sessions, notes and shelf links', async () => {
    const { cookie } = await signUp();
    const shelf = await call(createShelfRoute, { method: 'POST', cookie, body: { name: 'Keep' } });
    const { bookId, readId } = await readingBook(cookie, { shelfIds: [shelf.body.shelf.id] });
    await logSession(cookie, readId, { amount: 20 });
    const res = await call(deleteRoute, { method: 'DELETE', cookie, params: { bookId } });
    expect(res.status).toBe(204);
    expect(await prisma.read.count()).toBe(0);
    expect(await prisma.readingSession.count()).toBe(0);
    expect(await prisma.bookShelf.count()).toBe(0);
    expect(await prisma.shelf.count()).toBe(1);
  });

  it('puts books on shelves, but only your own shelves', async () => {
    const me = await signUp('Me');
    const them = await signUp('Them');
    const { book } = await addBook(me.cookie);
    const mine = await call(createShelfRoute, {
      method: 'POST',
      cookie: me.cookie,
      body: { name: 'A' },
    });
    const theirs = await call(createShelfRoute, {
      method: 'POST',
      cookie: them.cookie,
      body: { name: 'B' },
    });
    const params = { bookId: book.id };
    const ok = await call(setShelvesRoute, {
      method: 'PUT',
      cookie: me.cookie,
      params,
      body: { shelfIds: [mine.body.shelf.id, mine.body.shelf.id] },
    });
    expect(ok.body.book.shelves).toEqual([{ id: mine.body.shelf.id, name: 'A' }]);
    const stolen = await call(setShelvesRoute, {
      method: 'PUT',
      cookie: me.cookie,
      params,
      body: { shelfIds: [theirs.body.shelf.id] },
    });
    expect(stolen.status).toBe(404);
    const cleared = await call(setShelvesRoute, {
      method: 'PUT',
      cookie: me.cookie,
      params,
      body: { shelfIds: [] },
    });
    expect(cleared.body.book.shelves).toEqual([]);
  });

  it('enforces same-owner shelf links in the database itself', async () => {
    const me = await signUp('Me');
    const them = await signUp('Them');
    const { book } = await addBook(me.cookie);
    const theirs = await call(createShelfRoute, {
      method: 'POST',
      cookie: them.cookie,
      body: { name: 'B' },
    });
    await expect(
      prisma.bookShelf.create({
        data: { bookId: book.id, shelfId: theirs.body.shelf.id, userId: me.user.id },
      }),
    ).rejects.toThrow();
  });
});
