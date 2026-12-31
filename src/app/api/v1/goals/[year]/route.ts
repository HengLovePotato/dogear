import { GoalInput, YearParam } from '@/lib/schemas';
import { HttpError } from '@/server/http/errors';
import { authed, parseBody } from '@/server/http/route';
import { deleteGoal, getGoal, setGoal } from '@/server/services/insights.service';

type P = { year: string };

function year(raw: string): number {
  const parsed = YearParam.safeParse(raw);
  if (!parsed.success) throw new HttpError(404, 'NOT_FOUND', 'Goal not found');
  return parsed.data;
}

export const GET = authed<P>(async ({ user, params }) => getGoal(user, year(params.year)));

export const PUT = authed<P>(async ({ req, user, params }) => {
  const y = year(params.year);
  return setGoal(user, y, await parseBody(req, GoalInput));
});

export const DELETE = authed<P>(async ({ user, params }) => {
  await deleteGoal(user, year(params.year));
});
