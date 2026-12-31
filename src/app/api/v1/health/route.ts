import { prisma } from '@/server/db';
import { json } from '@/server/http/route';

export const dynamic = 'force-dynamic';

/** Liveness + database reachability, used by Docker and the e2e web server. */
export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return json({ status: 'ok' });
  } catch {
    return json({ status: 'degraded', database: 'unreachable' }, 503);
  }
}
