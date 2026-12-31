import { SetBookShelvesInput } from '@/lib/schemas';
import { authed, idParam, parseBody } from '@/server/http/route';
import { setBookShelves } from '@/server/services/books.service';

type P = { bookId: string };

/** Replace the set of shelves a book is on. */
export const PUT = authed<P>(async ({ req, user, params }) => {
  const id = idParam(params.bookId, 'Book');
  return { book: await setBookShelves(user, id, await parseBody(req, SetBookShelvesInput)) };
});
