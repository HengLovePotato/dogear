import { authed } from '@/server/http/route';
import { getToday } from '@/server/services/insights.service';

export const GET = authed(async ({ user }) => getToday(user));
