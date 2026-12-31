import { StartReadInput } from '@/lib/schemas';
import { authed, idParam, json, parseBody } from '@/server/http/route';
import { startRead } from '@/server/services/reads.service';

type P = { bookId: string };

/** Start a new read-through ("read again") or put the book back in the queue. */
export const POST = authed<P>(async ({ req, user, params }) => {
  const id = idParam(params.bookId, 'Book');
  const read = await startRead(user, id, await parseBody(req, StartReadInput));
  return json({ read }, 201);
});
