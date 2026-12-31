import { LogSessionInput } from '@/lib/schemas';
import { authed, idParam, json, parseBody } from '@/server/http/route';
import { getRead, logSession } from '@/server/services/reads.service';

type P = { readId: string };

export const GET = authed<P>(async ({ user, params }) => {
  const read = await getRead(user, idParam(params.readId, 'Read'));
  return { sessions: read.sessions };
});

export const POST = authed<P>(async ({ req, user, params }) => {
  const id = idParam(params.readId, 'Read');
  return json(await logSession(user, id, await parseBody(req, LogSessionInput)), 201);
});
