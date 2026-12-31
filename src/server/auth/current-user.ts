import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { getUserBySessionToken, type PublicUser } from '../services/auth.service';
import { SESSION_COOKIE } from './cookies';

/** The signed-in user for this request (memoised per render), or null. */
export const getCurrentUser = cache(async (): Promise<PublicUser | null> => {
  const store = await cookies();
  return getUserBySessionToken(store.get(SESSION_COOKIE)?.value);
});

/** For pages that need a user: redirects to /login otherwise. */
export async function requireUser(): Promise<PublicUser> {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  return user;
}
