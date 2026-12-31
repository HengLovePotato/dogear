import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// Prisma 7 reads connection settings from here rather than from schema.prisma.
// `prisma generate` doesn't need a database, so fall back to a placeholder URL.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: process.env.DATABASE_URL ?? 'postgresql://dogear:dogear@localhost:5432/dogear',
    shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL,
  },
});
