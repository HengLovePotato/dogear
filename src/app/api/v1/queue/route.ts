import { QueueInput } from '@/lib/schemas';
import { authed, parseBody } from '@/server/http/route';
import { getQueue, setQueue } from '@/server/services/reads.service';

export const GET = authed(async ({ user }) => ({ queue: await getQueue(user) }));

export const PUT = authed(async ({ req, user }) => ({
  queue: await setQueue(user, await parseBody(req, QueueInput)),
}));
