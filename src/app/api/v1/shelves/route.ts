import { ShelfInput } from '@/lib/schemas';
import { authed, json, parseBody } from '@/server/http/route';
import { createShelf, listShelves } from '@/server/services/books.service';

export const GET = authed(async ({ user }) => ({ shelves: await listShelves(user) }));

export const POST = authed(async ({ req, user }) =>
  json({ shelf: await createShelf(user, await parseBody(req, ShelfInput)) }, 201),
);
