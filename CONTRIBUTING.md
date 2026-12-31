# Contributing to Dogear

Thanks for helping. This guide covers setup, the workflow and what a good change looks like.

## Setup

Follow the [local quick start](README.md#locally). You need Node 22.12+ and PostgreSQL 16 with
two databases (`dogear`, `dogear_test`).

## Workflow

1. Open an issue first for anything larger than a small fix, so we can agree on the approach.
2. Branch from `main`: `feat/short-description` or `fix/short-description`.
3. Make the change with tests. Business rules go in `src/domain` with unit tests; anything that
   touches the database gets an integration test.
4. Run the checks CI runs:

   ```bash
   npm run lint && npm run format:check && npm run typecheck
   npm run openapi:export && git diff --exit-code docs/openapi.yaml
   npm test
   npm run build && npm run test:e2e
   ```

5. Open a pull request using the template. Keep it focused; screenshots help for UI changes.

## Commit messages

We use [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/):

```
feat(api): add ISBN lookup
fix(web): keep the queue order when a save fails
docs: explain the forecast window
```

Types: `feat`, `fix`, `docs`, `test`, `refactor`, `perf`, `build`, `ci`, `chore`. Scope is
optional (`api`, `web`, `db`, `domain`, `auth`, `e2e`).

## Code style

- TypeScript strict mode; no `any` outside tests.
- Prettier formats, ESLint must pass with zero warnings.
- Validate input with the Zod schemas in `src/lib/schemas.ts`; never trust the client.
- Scope every query by the signed-in user; return 404 for other people's data.
- Prefer a database constraint for invariants that must never break, and document it in
  [docs/DATABASE.md](docs/DATABASE.md).
- Record decisions with real alternatives as an ADR in [docs/adr](docs/adr/README.md).

## Changelog

Add a line under **Unreleased** in [CHANGELOG.md](CHANGELOG.md) for user-visible changes
([Keep a Changelog](https://keepachangelog.com/en/1.1.0/)).

## Working offline or behind a strict proxy

`npm ci` runs `prisma generate`, which fetches a Prisma engine binary by default. If that host is
blocked, `PRISMA_SCHEMA_ENGINE_BINARY=/bin/true npm ci` still generates the client (the
migration runner doesn't need the engine).
