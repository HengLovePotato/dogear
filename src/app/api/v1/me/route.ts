import { UpdateProfileInput } from '@/lib/schemas';
import { authed, parseBody } from '@/server/http/route';
import { updateProfile } from '@/server/services/auth.service';

export const GET = authed(async ({ user }) => ({ user }));

export const PATCH = authed(async ({ req, user }) => {
  const input = await parseBody(req, UpdateProfileInput);
  return { user: await updateProfile(user.id, input) };
});
