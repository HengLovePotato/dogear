import { LoginInput } from '@/lib/schemas';
import { sessionCookie } from '@/server/auth/cookies';
import { clientKey, json, open, parseBody } from '@/server/http/route';
import { login } from '@/server/services/auth.service';

export const POST = open(async ({ req }) => {
  const input = await parseBody(req, LoginInput);
  const { user, token, expiresAt } = await login(input, clientKey(req));
  return json({ user }, 200, { 'set-cookie': sessionCookie(token, expiresAt) });
});
