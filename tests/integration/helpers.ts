import { prisma } from '@/server/db';
import { resetRateLimits } from '@/server/auth/rate-limit';
import { setClock } from '@/server/clock';
import { POST as registerRoute } from '@/app/api/v1/auth/register/route';

type Handler<P> = (req: Request, ctx: { params: Promise<P> }) => Promise<Response>;

export interface CallOptions<P> {
  method?: string;
  url?: string;
  body?: unknown;
  cookie?: string;
  params?: P;
  headers?: Record<string, string>;
}

export interface CallResult<T = any> {
  status: number;
  body: T;
  headers: Headers;
}

/** Invokes a Next.js route handler directly with a real Request, like the server would. */
export async function call<T = any, P = Record<string, never>>(
  handler: Handler<P>,
  { method = 'GET', url = '/api/v1/test', body, cookie, params, headers = {} }: CallOptions<P> = {},
): Promise<CallResult<T>> {
  const init: RequestInit = { method, headers: { host: 'localhost:3000', ...headers } };
  if (cookie) (init.headers as Record<string, string>).cookie = cookie;
  if (body !== undefined) {
    (init.headers as Record<string, string>)['content-type'] ??= 'application/json';
    init.body = typeof body === 'string' ? body : JSON.stringify(body);
  }
  const res = await handler(new Request(`http://localhost:3000${url}`, init), {
    params: Promise.resolve((params ?? {}) as P),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, headers: res.headers };
}

export function cookieFrom(res: CallResult): string {
  const set = res.headers.get('set-cookie') ?? '';
  return set.split(';')[0] ?? '';
}

let counter = 0;

export async function signUp(name = 'Ada', timezone = 'UTC') {
  counter += 1;
  const email = `${name.toLowerCase()}${counter}-${Date.now()}@example.test`;
  const res = await call(registerRoute, {
    method: 'POST',
    body: { email, name, password: 'correct-horse-battery', timezone },
  });
  if (res.status !== 201) throw new Error(`sign-up failed: ${JSON.stringify(res.body)}`);
  return { cookie: cookieFrom(res), user: res.body.user, email };
}

/** 2027-01-15 (a Friday) at noon UTC unless told otherwise. */
export const NOON = '2027-01-15T12:00:00Z';
export const TODAY = '2027-01-15';

export async function resetDatabase(at: string = NOON) {
  resetRateLimits();
  setClock(at);
  await prisma.$executeRawUnsafe(
    'TRUNCATE users, auth_sessions, books, reads, reading_sessions, shelves, book_shelves, notes, goals CASCADE',
  );
}
