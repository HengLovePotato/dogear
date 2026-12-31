import { migrate } from '../../prisma/migrate';

export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://dogear:dogear@localhost:5432/dogear_test';

/** Rebuilds the test database from the migrations once per run. */
export default async function setup() {
  await migrate({ databaseUrl: TEST_DATABASE_URL, reset: true, log: () => undefined });
}
