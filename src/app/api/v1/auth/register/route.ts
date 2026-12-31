import { RegisterInput } from '@/lib/schemas';
import { sessionCookie } from '@/server/auth/cookies';
import { json, open, parseBody } from '@/server/http/route';
import { register } from '@/server/services/auth.service';

export const POST = open(async ({ req }) => {
  const input = await parseBody(req, RegisterInput);
  const { user, token, expiresAt } = await register(input);
  return json({ user }, 201, { 'set-cookie': sessionCookie(token, expiresAt) });
});
