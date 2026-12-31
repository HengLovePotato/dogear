---
status: accepted
date: 2027-01-01
---

# Prisma Client with plain SQL migrations

## Context and problem statement

We want typed queries, but the most important rules in this app are database invariants that
Prisma's schema language can't express: a CHECK tying each read status to its dates, composite
same-owner foreign keys, a partial unique index for "one open read per book" and a unique index
on `lower(name)`. How do we keep both?

## Decision drivers

- Invariants enforced by PostgreSQL, not only by application code.
- Typed, ergonomic queries in services.
- No native binary download needed at deploy time or in CI.

## Considered options

1. Prisma Client + `prisma migrate` generated SQL, edited by hand.
2. Prisma Client + hand-written SQL migrations applied by a small runner (`prisma/migrate.ts`).
3. Drizzle or Kysely with SQL migrations.

## Decision outcome

Chosen option: **2**. `schema.prisma` describes the tables for the client; SQL files add the
constraints. The runner applies them in order inside transactions under an advisory lock and
records them in `_prisma_migrations` with Prisma's checksum, so `prisma migrate deploy` remains a
drop-in alternative. A drift test compares the schema file with `information_schema` and lists
every expected constraint.

### Consequences

- Good: the invariants are in the database and tested.
- Good: the runtime image only needs Node; `prisma generate` runs at install time.
- Bad: migrations are written by hand. The drift test is the safety net.

## More information

See [DATABASE.md](../DATABASE.md) for the constraint list and the steps to add a migration.
