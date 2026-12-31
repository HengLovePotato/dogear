import { POST as loginRoute } from '@/app/api/v1/auth/login/route';
import { GET as statsRoute } from '@/app/api/v1/stats/route';
import { GET as todayRoute } from '@/app/api/v1/today/route';
import { prisma } from '@/server/db';
import { replay } from '@/domain/progress';
import { fromDbDate } from '@/domain/dates';
import { DEMO_ACCOUNTS, DEMO_PASSWORD, seed } from '../../prisma/seed';
import { call, cookieFrom, resetDatabase } from './helpers';
import { TEST_DATABASE_URL } from './global-setup';

afterAll(() => prisma.$disconnect());

// Seed on a few different "todays", including a year boundary and a leap day.
describe.each([['2027-01-15T12:00:00Z'], ['2026-12-31T20:46:00Z'], ['2028-02-29T09:00:00Z']])(
  'demo seed at %s',
  (at) => {
    beforeAll(async () => {
      await resetDatabase(at);
      await seed({ databaseUrl: TEST_DATABASE_URL, now: new Date(at), log: () => undefined });
    });

    it('creates both demo accounts that can sign in', async () => {
      for (const account of DEMO_ACCOUNTS) {
        const res = await call(loginRoute, {
          method: 'POST',
          body: { email: account.email, password: DEMO_PASSWORD },
        });
        expect(res.status).toBe(200);
      }
    });

    it('only creates reads whose replayed progress fits the book', async () => {
      const reads = await prisma.read.findMany({ include: { book: true, sessions: true } });
      expect(reads.length).toBeGreaterThan(30);
      for (const r of reads) {
        const rp = replay(
          r.sessions.map((s) => ({
            id: s.id,
            date: fromDbDate(s.date),
            endPosition: s.endPosition,
            minutes: s.minutes,
            createdAt: s.createdAt,
          })),
        );
        expect(rp.position).toBeLessThanOrEqual(r.book.length);
        if (r.status === 'FINISHED') expect(rp.position).toBe(r.book.length);
        if (r.status === 'WANT_TO_READ') expect(rp.sessions).toHaveLength(0);
        if (r.startedOn && rp.sessions[0]) {
          expect(rp.sessions[0].date >= fromDbDate(r.startedOn)).toBe(true);
        }
        expect(rp.sessions.every((s) => s.units > 0)).toBe(true);
      }
    });

    it('gives the main demo reader a lively dashboard', async () => {
      const login = await call(loginRoute, {
        method: 'POST',
        body: { email: 'demo@dogear.app', password: DEMO_PASSWORD },
      });
      const cookie = cookieFrom(login);
      const today = await call(todayRoute, { cookie });
      expect(today.body.reading).toHaveLength(3);
      expect(today.body.upNext).toHaveLength(5);
      expect(today.body.streak.current).toBeGreaterThanOrEqual(20);
      expect(today.body.streak.readToday).toBe(true);
      expect(today.body.goal).toMatchObject({ targetBooks: 30 });
      const lastYear = Number(today.body.today.slice(0, 4)) - 1;
      const stats = await call(statsRoute, { cookie, url: `/api/v1/stats?year=${lastYear}` });
      expect(stats.body.books).toBeGreaterThanOrEqual(10);
    });

    it('is idempotent for the demo accounts', async () => {
      await seed({ databaseUrl: TEST_DATABASE_URL, now: new Date(at), log: () => undefined });
      expect(await prisma.user.count()).toBe(2);
    });
  },
);
