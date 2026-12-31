import { POST as createBookRoute } from '@/app/api/v1/books/route';
import { GET as bookRoute } from '@/app/api/v1/books/[bookId]/route';
import { POST as sessionsRoute } from '@/app/api/v1/reads/[readId]/sessions/route';
import { POST as transitionRoute } from '@/app/api/v1/reads/[readId]/transitions/route';
import { call } from './helpers';

export async function addBook(cookie: string, body: object = {}) {
  const res = await call(createBookRoute, {
    method: 'POST',
    cookie,
    body: { title: `Book ${Math.random().toString(36).slice(2, 7)}`, length: 300, ...body },
  });
  if (res.status !== 201) throw new Error(JSON.stringify(res.body));
  return res.body as {
    book: { id: string; length: number; [key: string]: any };
    primary: any;
    reads: any[];
  };
}

/** Adds a book that is being read (started `startedOn`) and returns its ids. */
export async function readingBook(cookie: string, body: object = {}) {
  const detail = await addBook(cookie, { status: 'READING', startedOn: '2027-01-01', ...body });
  return { bookId: detail.book.id, readId: detail.primary.id as string, detail };
}

export function logSession(cookie: string, readId: string, body: object) {
  return call(sessionsRoute, { method: 'POST', cookie, params: { readId }, body });
}

export function act(cookie: string, readId: string, body: object) {
  return call(transitionRoute, { method: 'POST', cookie, params: { readId }, body });
}

export async function book(cookie: string, bookId: string) {
  return call(bookRoute, { cookie, params: { bookId } });
}
