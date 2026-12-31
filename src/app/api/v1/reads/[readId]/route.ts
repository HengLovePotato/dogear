import { UpdateReadInput } from '@/lib/schemas';
import { authed, idParam, parseBody } from '@/server/http/route';
import { deleteRead, getRead, updateRead } from '@/server/services/reads.service';

type P = { readId: string };

export const GET = authed<P>(async ({ user, params }) => ({
  read: await getRead(user, idParam(params.readId, 'Read')),
}));

export const PATCH = authed<P>(async ({ req, user, params }) => {
  const id = idParam(params.readId, 'Read');
  return { read: await updateRead(user, id, await parseBody(req, UpdateReadInput)) };
});

export const DELETE = authed<P>(async ({ user, params }) => {
  await deleteRead(user, idParam(params.readId, 'Read'));
});
