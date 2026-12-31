import { z } from 'zod';
import { DomainError } from '@/domain/errors';
import { Prisma } from '@/generated/prisma/client';
import { readCookie, SESSION_COOKIE } from '../auth/cookies';
import { getUserBySessionToken, type PublicUser } from '../services/auth.service';
import { HttpError, unauthenticated } from './errors';

export interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

export function json(data: unknown, status = 200, headers?: HeadersInit): Response {
  return Response.json(data, { status, headers });
}

function errorResponse(status: number, code: string, message: string, details?: unknown) {
  const body: ErrorBody = {
    error: { code, message, ...(details === undefined ? {} : { details }) },
  };
  return json(body, status);
}

export function toErrorResponse(error: unknown): Response {
  if (error instanceof HttpError) {
    return errorResponse(error.status, error.code, error.message, error.details);
  }
  if (error instanceof DomainError) {
    return errorResponse(error.status, error.code, error.message, error.details);
  }
  if (error instanceof z.ZodError) {
    return errorResponse(
      422,
      'VALIDATION_FAILED',
      'Some fields are invalid',
      z.flattenError(error),
    );
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
    return errorResponse(404, 'NOT_FOUND', 'Resource not found');
  }
  console.error('[api] unhandled error', error);
  return errorResponse(500, 'INTERNAL', 'Something went wrong on our side');
}

/** Parses and validates a JSON body. 415 without a JSON content type, 400 for broken JSON. */
export async function parseBody<S extends z.ZodType>(
  req: Request,
  schema: S,
): Promise<z.output<S>> {
  const type = req.headers.get('content-type') ?? '';
  if (!type.toLowerCase().includes('application/json')) {
    throw new HttpError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Send the request body as application/json');
  }
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new HttpError(400, 'BAD_REQUEST', 'The request body is not valid JSON');
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new HttpError(
      422,
      'VALIDATION_FAILED',
      'Some fields are invalid',
      z.flattenError(result.error),
    );
  }
  return result.data;
}

export function parseQuery<S extends z.ZodType>(req: Request, schema: S): z.output<S> {
  const params = Object.fromEntries(new URL(req.url).searchParams);
  const result = schema.safeParse(params);
  if (!result.success) {
    throw new HttpError(
      422,
      'VALIDATION_FAILED',
      'Some query parameters are invalid',
      z.flattenError(result.error),
    );
  }
  return result.data;
}

/**
 * Cross-site request guard for state-changing methods. The session cookie is SameSite=Lax, which
 * already stops cross-site POST/PATCH/DELETE from carrying it; this also rejects requests whose
 * Origin header names a different host.
 */
function assertSameOrigin(req: Request) {
  if (req.method === 'GET' || req.method === 'HEAD') return;
  const origin = req.headers.get('origin');
  if (!origin) return;
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new HttpError(403, 'FORBIDDEN', 'Cross-site request rejected');
  }
  if (host && originHost !== host) {
    throw new HttpError(403, 'FORBIDDEN', 'Cross-site request rejected');
  }
}

export function clientKey(req: Request): string {
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    'local'
  );
}

export function sessionToken(req: Request): string | undefined {
  return readCookie(req.headers.get('cookie'), SESSION_COOKIE);
}

type RouteContext<P> = { params: Promise<P> };

interface PublicArgs<P> {
  req: Request;
  params: P;
}
interface AuthedArgs<P> extends PublicArgs<P> {
  user: PublicUser;
  token: string;
}

type Result = Response | object | void;

function finish(result: Result): Response {
  if (result instanceof Response) return result;
  if (result === undefined) return new Response(null, { status: 204 });
  return json(result);
}

/** Wraps a route handler that requires a signed-in user. */
export function authed<P = Record<string, never>>(
  handler: (args: AuthedArgs<P>) => Promise<Result>,
) {
  return async (req: Request, ctx: RouteContext<P>): Promise<Response> => {
    try {
      assertSameOrigin(req);
      const token = sessionToken(req);
      const user = await getUserBySessionToken(token);
      if (!user || !token) throw unauthenticated();
      return finish(await handler({ req, params: await ctx.params, user, token }));
    } catch (error) {
      return toErrorResponse(error);
    }
  };
}

/** Wraps a route handler that works without a session (sign-in, register, health). */
export function open<P = Record<string, never>>(handler: (args: PublicArgs<P>) => Promise<Result>) {
  return async (req: Request, ctx: RouteContext<P>): Promise<Response> => {
    try {
      assertSameOrigin(req);
      return finish(await handler({ req, params: await ctx.params }));
    } catch (error) {
      return toErrorResponse(error);
    }
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Path ids that aren't UUIDs can't name anything: answer 404 before touching the database. */
export function idParam(value: string, what = 'Resource'): string {
  if (!UUID.test(value)) throw new HttpError(404, 'NOT_FOUND', `${what} not found`);
  return value.toLowerCase();
}
