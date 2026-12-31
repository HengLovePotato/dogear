import { ShelfInput } from '@/lib/schemas';
import { authed, idParam, parseBody } from '@/server/http/route';
import { deleteShelf, renameShelf } from '@/server/services/books.service';

type P = { shelfId: string };

export const PATCH = authed<P>(async ({ req, user, params }) => {
  const id = idParam(params.shelfId, 'Shelf');
  return { shelf: await renameShelf(user, id, await parseBody(req, ShelfInput)) };
});

export const DELETE = authed<P>(async ({ user, params }) => {
  await deleteShelf(user, idParam(params.shelfId, 'Shelf'));
});
