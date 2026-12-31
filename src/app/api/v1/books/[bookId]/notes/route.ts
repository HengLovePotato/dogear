import { NoteInput } from '@/lib/schemas';
import { authed, idParam, json, parseBody } from '@/server/http/route';
import { createNote, listNotes } from '@/server/services/books.service';

type P = { bookId: string };

export const GET = authed<P>(async ({ user, params }) => ({
  notes: await listNotes(user, idParam(params.bookId, 'Book')),
}));

export const POST = authed<P>(async ({ req, user, params }) => {
  const id = idParam(params.bookId, 'Book');
  return json({ note: await createNote(user, id, await parseBody(req, NoteInput)) }, 201);
});
