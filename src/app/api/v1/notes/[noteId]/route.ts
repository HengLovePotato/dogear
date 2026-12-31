import { UpdateNoteInput } from '@/lib/schemas';
import { authed, idParam, parseBody } from '@/server/http/route';
import { deleteNote, updateNote } from '@/server/services/books.service';

type P = { noteId: string };

export const PATCH = authed<P>(async ({ req, user, params }) => {
  const id = idParam(params.noteId, 'Note');
  return { note: await updateNote(user, id, await parseBody(req, UpdateNoteInput)) };
});

export const DELETE = authed<P>(async ({ user, params }) => {
  await deleteNote(user, idParam(params.noteId, 'Note'));
});
