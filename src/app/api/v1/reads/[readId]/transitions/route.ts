import { TransitionInput } from '@/lib/schemas';
import { authed, idParam, parseBody } from '@/server/http/route';
import { transition } from '@/server/services/reads.service';

type P = { readId: string };

/** start | pause | resume | finish | abandon | reopen — see src/domain/read-status.ts. */
export const POST = authed<P>(async ({ req, user, params }) => {
  const id = idParam(params.readId, 'Read');
  return { read: await transition(user, id, await parseBody(req, TransitionInput)) };
});
