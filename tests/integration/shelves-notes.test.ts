import {
  GET as notesRoute,
  POST as createNoteRoute,
} from '@/app/api/v1/books/[bookId]/notes/route';
import {
  DELETE as deleteNoteRoute,
  PATCH as patchNoteRoute,
} from '@/app/api/v1/notes/[noteId]/route';
import { GET as shelvesRoute, POST as createShelfRoute } from '@/app/api/v1/shelves/route';
import {
  DELETE as deleteShelfRoute,
  PATCH as renameShelfRoute,
} from '@/app/api/v1/shelves/[shelfId]/route';
import { prisma } from '@/server/db';
import { addBook } from './api-helpers';
import { call, resetDatabase, signUp } from './helpers';

beforeEach(() => resetDatabase());
afterAll(() => prisma.$disconnect());

describe('shelves', () => {
  it('creates, counts, renames and deletes shelves with names unique per reader', async () => {
    const { cookie } = await signUp();
    const created = await call(createShelfRoute, {
      method: 'POST',
      cookie,
      body: { name: 'Sci-fi' },
    });
    expect(created.status).toBe(201);
    const shelfId = created.body.shelf.id;
    await addBook(cookie, { shelfIds: [shelfId] });
    await addBook(cookie, { shelfIds: [shelfId] });

    const dup = await call(createShelfRoute, {
      method: 'POST',
      cookie,
      body: { name: '  SCI-FI ' },
    });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('SHELF_EXISTS');
    const other = await signUp('Other');
    const fine = await call(createShelfRoute, {
      method: 'POST',
      cookie: other.cookie,
      body: { name: 'Sci-fi' },
    });
    expect(fine.status).toBe(201);

    const list = await call(shelvesRoute, { cookie });
    expect(list.body.shelves).toEqual([expect.objectContaining({ name: 'Sci-fi', bookCount: 2 })]);

    const renamed = await call(renameShelfRoute, {
      method: 'PATCH',
      cookie,
      params: { shelfId },
      body: { name: 'Science fiction' },
    });
    expect(renamed.body.shelf).toMatchObject({ name: 'Science fiction', bookCount: 2 });
    await call(createShelfRoute, { method: 'POST', cookie, body: { name: 'Fantasy' } });
    const clash = await call(renameShelfRoute, {
      method: 'PATCH',
      cookie,
      params: { shelfId },
      body: { name: 'fantasy' },
    });
    expect(clash.status).toBe(409);
    const notMine = await call(deleteShelfRoute, {
      method: 'DELETE',
      cookie: other.cookie,
      params: { shelfId },
    });
    expect(notMine.status).toBe(404);
    const del = await call(deleteShelfRoute, { method: 'DELETE', cookie, params: { shelfId } });
    expect(del.status).toBe(204);
    expect(await prisma.book.count()).toBe(2);
    expect(await prisma.bookShelf.count()).toBe(0);
  });
});

describe('notes', () => {
  it('adds quotes and notes ordered by page, within the book’s length', async () => {
    const { cookie } = await signUp();
    const { book } = await addBook(cookie, { length: 250 });
    const params = { bookId: book.id };
    const quote = await call(createNoteRoute, {
      method: 'POST',
      cookie,
      params,
      body: { kind: 'QUOTE', page: 120, text: 'A quote worth keeping.' },
    });
    expect(quote.status).toBe(201);
    await call(createNoteRoute, {
      method: 'POST',
      cookie,
      params,
      body: { text: 'General thought' },
    });
    await call(createNoteRoute, {
      method: 'POST',
      cookie,
      params,
      body: { page: 12, text: 'Early' },
    });
    const tooFar = await call(createNoteRoute, {
      method: 'POST',
      cookie,
      params,
      body: { page: 251, text: 'Nope' },
    });
    expect(tooFar.status).toBe(422);
    expect(tooFar.body.error.code).toBe('NOTE_PAST_END');
    const blank = await call(createNoteRoute, {
      method: 'POST',
      cookie,
      params,
      body: { text: '  ' },
    });
    expect(blank.status).toBe(422);

    const list = await call(notesRoute, { cookie, params });
    expect(list.body.notes.map((n: any) => n.page)).toEqual([12, 120, null]);

    const noteId = quote.body.note.id;
    const edited = await call(patchNoteRoute, {
      method: 'PATCH',
      cookie,
      params: { noteId },
      body: { text: 'Edited quote', page: 121 },
    });
    expect(edited.body.note).toMatchObject({ text: 'Edited quote', page: 121, kind: 'QUOTE' });
    const editTooFar = await call(patchNoteRoute, {
      method: 'PATCH',
      cookie,
      params: { noteId },
      body: { page: 999 },
    });
    expect(editTooFar.status).toBe(422);

    const other = await signUp('Other');
    expect((await call(notesRoute, { cookie: other.cookie, params })).status).toBe(404);
    expect(
      (await call(deleteNoteRoute, { method: 'DELETE', cookie: other.cookie, params: { noteId } }))
        .status,
    ).toBe(404);
    expect(
      (await call(deleteNoteRoute, { method: 'DELETE', cookie, params: { noteId } })).status,
    ).toBe(204);
  });
});
