/**
 * Applies the SQL migrations in prisma/migrations, in name order, each in its own transaction.
 *
 * It records progress in Prisma's own `_prisma_migrations` table using the same columns and the
 * same SHA-256 checksum, so this runner and `prisma migrate deploy` / `prisma migrate dev` can be
 * used interchangeably on one database. We ship this small runner so the production image and CI
 * don't need Prisma's native schema-engine binary at deploy time (see docs/adr/0002).
 *
 * Usage:
 *   tsx prisma/migrate.ts            apply pending migrations to DATABASE_URL
 *   tsx prisma/migrate.ts --reset    drop everything in the public schema first (dev/test only)
 */
import 'dotenv/config';
import { createHash, randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const MIGRATIONS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');
const LOCK_KEY = 20_270_101; // arbitrary constant for pg_advisory_lock

export interface MigrateOptions {
  databaseUrl: string;
  reset?: boolean;
  log?: (message: string) => void;
}

export async function migrate({ databaseUrl, reset = false, log = console.info }: MigrateOptions) {
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_KEY]);
    if (reset) {
      log('Resetting the public schema…');
      await client.query('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;');
    }
    await client.query(`
      CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
        "id"                  VARCHAR(36) PRIMARY KEY NOT NULL,
        "checksum"            VARCHAR(64) NOT NULL,
        "finished_at"         TIMESTAMPTZ,
        "migration_name"      VARCHAR(255) NOT NULL,
        "logs"                TEXT,
        "rolled_back_at"      TIMESTAMPTZ,
        "started_at"          TIMESTAMPTZ NOT NULL DEFAULT now(),
        "applied_steps_count" INTEGER NOT NULL DEFAULT 0
      )`);

    const applied = await client.query<{ migration_name: string; checksum: string }>(
      `SELECT migration_name, checksum FROM "_prisma_migrations"
        WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`,
    );
    const appliedByName = new Map(applied.rows.map((r) => [r.migration_name, r.checksum]));

    const entries = await readdir(MIGRATIONS_DIR, { withFileTypes: true });
    const names = entries
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .sort();

    let count = 0;
    for (const name of names) {
      const sql = await readFile(path.join(MIGRATIONS_DIR, name, 'migration.sql'), 'utf8');
      const checksum = createHash('sha256').update(sql).digest('hex');
      const previous = appliedByName.get(name);
      if (previous) {
        if (previous !== checksum) {
          throw new Error(
            `Migration ${name} was edited after it was applied (checksum mismatch). ` +
              'Create a new migration instead of changing an applied one.',
          );
        }
        continue;
      }
      const id = randomUUID();
      await client.query('BEGIN');
      try {
        await client.query(
          `INSERT INTO "_prisma_migrations" (id, checksum, migration_name, started_at)
           VALUES ($1, $2, $3, now())`,
          [id, checksum, name],
        );
        await client.query(sql);
        await client.query(
          `UPDATE "_prisma_migrations" SET finished_at = now(), applied_steps_count = 1 WHERE id = $1`,
          [id],
        );
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw new Error(`Migration ${name} failed: ${(error as Error).message}`, { cause: error });
      }
      log(`Applied ${name}`);
      count += 1;
    }
    log(count === 0 ? 'Database is up to date.' : `Applied ${count} migration(s).`);
    return count;
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [LOCK_KEY]).catch(() => undefined);
    await client.end();
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error('DATABASE_URL is not set. Copy .env.example to .env first.');
    process.exit(1);
  }
  migrate({ databaseUrl, reset: process.argv.includes('--reset') }).catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
