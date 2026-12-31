import { authed, idParam } from '@/server/http/route';
import { deleteSession } from '@/server/services/reads.service';

type P = { sessionId: string };

/** Deletes a session; the read's progress is replayed without it. */
export const DELETE = authed<P>(async ({ user, params }) => ({
  read: await deleteSession(user, idParam(params.sessionId, 'Session')),
}));
