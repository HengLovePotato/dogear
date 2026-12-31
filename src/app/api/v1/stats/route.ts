import { yearOf } from '@/domain/dates';
import { YearQuery } from '@/lib/schemas';
import { authed, parseQuery } from '@/server/http/route';
import { getStats } from '@/server/services/insights.service';
import { todayFor } from '@/server/services/reads.service';

export const GET = authed(async ({ req, user }) => {
  const { year } = parseQuery(req, YearQuery);
  return getStats(user, year ?? yearOf(todayFor(user)));
});
