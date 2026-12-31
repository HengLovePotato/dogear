import { BooksQuery, CreateBookInput } from '@/lib/schemas';
import { authed, json, parseBody, parseQuery } from '@/server/http/route';
import { createBook, listBooks } from '@/server/services/books.service';

export const GET = authed(async ({ req, user }) => ({
  books: await listBooks(user, parseQuery(req, BooksQuery)),
}));

export const POST = authed(async ({ req, user }) => {
  const input = await parseBody(req, CreateBookInput);
  return json(await createBook(user, input), 201);
});
