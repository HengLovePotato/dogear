import { UpdateBookInput } from '@/lib/schemas';
import { authed, idParam, parseBody } from '@/server/http/route';
import { deleteBook, getBook, updateBook } from '@/server/services/books.service';

type P = { bookId: string };

export const GET = authed<P>(async ({ user, params }) =>
  getBook(user, idParam(params.bookId, 'Book')),
);

export const PATCH = authed<P>(async ({ req, user, params }) => {
  const id = idParam(params.bookId, 'Book');
  return updateBook(user, id, await parseBody(req, UpdateBookInput));
});

export const DELETE = authed<P>(async ({ user, params }) => {
  await deleteBook(user, idParam(params.bookId, 'Book'));
});
