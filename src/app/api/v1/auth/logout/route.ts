import { clearedSessionCookie } from '@/server/auth/cookies';
import { open, sessionToken } from '@/server/http/route';
import { logout } from '@/server/services/auth.service';

export const POST = open(async ({ req }) => {
  await logout(sessionToken(req));
  return new Response(null, { status: 204, headers: { 'set-cookie': clearedSessionCookie() } });
});
