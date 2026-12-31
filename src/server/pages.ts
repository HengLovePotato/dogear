import 'server-only';
import { notFound } from 'next/navigation';
import { HttpError } from './http/errors';

/** For server pages: a 404 from a service (missing, or not yours) becomes Next's notFound(). */
export async function orNotFound<T>(promise: Promise<T>): Promise<T> {
  try {
    return await promise;
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) notFound();
    throw error;
  }
}
