<div align="center">

<img src="src/app/icon.svg" width="72" height="72" alt="" />

# Dogear

**A reading tracker that knows where you are in every book.**

Progress replayed from your sessions, finish-date forecasts, a yearly goal that tells you whether
you're on pace, and streaks.

[![CI](https://github.com/HengLovePotato/dogear/actions/workflows/ci.yml/badge.svg)](https://github.com/HengLovePotato/dogear/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Next.js 16](https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178c6?logo=typescript&logoColor=white)
![Prisma 7](https://img.shields.io/badge/Prisma-7-2d3748?logo=prisma)
![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169e1?logo=postgresql&logoColor=white)

</div>

![Today: three books on the go with progress, forecasts and quick logging; streak, goal and up-next queue on the right](docs/screenshots/today.png)

## Why

Most reading apps are catalogues: they know _which_ books you've read, not _how_ the one in your
bag is going. If you read a few books at once, you want to log "I'm on page 212" in two seconds,
see when you'll realistically finish, know whether your yearly goal is slipping, and never have
a re-read chapter or a forgotten day mess up the numbers. Dogear does that.

## Features

- **Two-second logging.** "I'm on page 212" or "I read 30 pages", optionally with minutes spent,
  an earlier day and a note. Audiobooks log minutes (type `3:25`).
- **Progress that can't double count.** Sessions store where you ended; pages read are replayed
  in order, so re-reading, backfilling and deleting all come out right
  ([ADR 0003](docs/adr/0003-progress-as-replayed-positions.md)).
- **Forecasts that include rest days.** Your last 14 days of reading become an expected finish
  date. Set a finish-by date and you get pages a day needed and _On track_ / _Behind_ /
  _Overdue_.
- **A real read lifecycle.** Up next → reading ⇄ paused → finished or did-not-finish, reopen, and
  "read again" as a new read-through. One open read per book is enforced by the database.
- **Up-next queue** you can reorder; logging on a queued book starts it.
- **Yearly goals** in books (and optionally pages), judged against the calendar in your time zone:
  ahead, on pace, behind, with books-a-week to catch up and a month-by-month chart.
- **Streaks** of consecutive reading days that stay alive until midnight.
- **Year in reading**: books, pages and listening per month, genres, median days to finish,
  pages an hour, top rated.
- **Shelves, notes and quotes** (by page), ratings and reviews, ISBN check-digit validation,
  generated covers (no images fetched).
- **Safe under concurrency.** Row locks serialise writes per read; tests fire eight logs at once
  ([ADR 0004](docs/adr/0004-row-locks-serialise-writes-per-read.md)).

## Screenshots

| Library                                                                                           | Book                                                                                  |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| ![Library with status tabs, search and shelf filter](docs/screenshots/library.png)                | ![Book page with progress, forecast, sessions and shelves](docs/screenshots/book.png) |
| **Yearly goal**                                                                                   | **Year in reading**                                                                   |
| ![Goal page with a cumulative chart against an even-pace target line](docs/screenshots/goals.png) | ![Stats page with books and pages per month and genres](docs/screenshots/stats.png)   |

<p align="center">
  <img src="docs/screenshots/mobile-today.png" width="300" alt="Today on a phone, with the bottom tab bar" />
</p>

## Tech stack

| Layer      | Choice                                                                                                                  |
| ---------- | ----------------------------------------------------------------------------------------------------------------------- |
| Web + API  | [Next.js 16](https://nextjs.org/) App Router: server components, client components, REST route handlers under `/api/v1` |
| UI         | React 19, TypeScript 6, Tailwind CSS 4                                                                                  |
| Validation | Zod 4 (shared by API, forms and the OpenAPI document)                                                                   |
| Data       | PostgreSQL 16, Prisma Client 7 with the `pg` driver adapter, hand-written SQL migrations                                |
| Auth       | Email + password (scrypt), HttpOnly session cookie, hashed session tokens                                               |
| Tests      | Vitest (unit, integration against PostgreSQL, jsdom components), Playwright (desktop + mobile)                          |
| Tooling    | ESLint, Prettier, GitHub Actions, Dependabot, Docker                                                                    |

## Architecture

One Next.js process serves both the pages and the REST API; services hold the transactions and
locks; a pure domain layer holds the rules; PostgreSQL enforces the invariants.

```mermaid
flowchart LR
    browser["Browser"] -- "pages + /api/v1<br/>(session cookie)" --> web
    subgraph web["Next.js app (one process)"]
        pages["Server components"] --> services
        routes["Route handlers<br/>Zod validation"] --> services
        services["Services<br/>transactions, row locks"] --> domain["Domain (pure)<br/>replay, states, pace,<br/>goal, streaks, stats"]
    end
    services -- "Prisma Client" --> db[("PostgreSQL 16")]
```

More in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): C4 diagrams, data flow, sequences, the
read state machine and deployment.

## Quick start

### With Docker

```bash
git clone https://github.com/HengLovePotato/dogear.git
cd dogear
docker compose up --build
```

Open <http://localhost:3000> and sign in with a demo account. Compose starts PostgreSQL, applies
migrations and seeds the demo accounts (one-shot `migrate` service), then starts the app.

### Locally

Requires Node 22.12+ and PostgreSQL 16.

```bash
git clone https://github.com/HengLovePotato/dogear.git
cd dogear
cp .env.example .env
# create the role and databases used in .env.example (or edit .env to match yours)
psql -U postgres -c "CREATE ROLE dogear LOGIN CREATEDB PASSWORD 'dogear'"
createdb -U dogear dogear && createdb -U dogear dogear_test
npm ci
npm run db:migrate
npm run db:seed
npm run dev
```

## Demo accounts

| Email             | Password      | What's there                                                                                                                                  |
| ----------------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `demo@dogear.app` | `dogear-demo` | Mei (Kuala Lumpur): about 30 books and 14 months of history, three on the go (one paused), a did-not-finish, a re-read, shelves, notes, goals |
| `sam@dogear.app`  | `dogear-demo` | Sam (London): a smaller library                                                                                                               |

The history is generated relative to today, so the dashboard always looks lived-in.

## Configuration

| Variable                 | Default                                                 | Purpose                                                        |
| ------------------------ | ------------------------------------------------------- | -------------------------------------------------------------- |
| `DATABASE_URL`           | — (required)                                            | PostgreSQL connection for the app, migrations and seed         |
| `TEST_DATABASE_URL`      | `postgresql://dogear:dogear@localhost:5432/dogear_test` | Integration tests (reset on every run)                         |
| `COOKIE_SECURE`          | `auto`                                                  | `true`, `false`, or `auto` (secure when `NODE_ENV=production`) |
| `SESSION_TTL_DAYS`       | `30`                                                    | How long a sign-in lasts                                       |
| `AUTH_RATE_LIMIT`        | `10`                                                    | Failed sign-ins allowed per email + IP per 15 minutes          |
| `SCRYPT_COST_LOG2`       | `17`                                                    | Password hashing cost (tests use 12)                           |
| `SEED_DEMO`              | `true` (compose)                                        | Whether the `migrate` service resets the demo accounts         |
| `PLAYWRIGHT_CHROME_PATH` | —                                                       | Use an installed Chrome for e2e tests                          |

## Scripts

| Script                                                       | What it does                                                |
| ------------------------------------------------------------ | ----------------------------------------------------------- |
| `npm run dev`                                                | Development server on port 3000                             |
| `npm run build` / `npm start`                                | Production build / server                                   |
| `npm run lint` · `npm run format` · `npm run format:check`   | ESLint · Prettier                                           |
| `npm run typecheck`                                          | Next route types + `tsc --noEmit`                           |
| `npm run db:migrate` · `db:reset` · `db:seed`                | Apply migrations · rebuild the schema · reset demo accounts |
| `npm test`                                                   | Unit, integration and component tests                       |
| `npm run test:unit` · `test:integration` · `test:components` | One Vitest project                                          |
| `npm run test:e2e`                                           | Playwright, desktop and mobile (run `npm run build` first)  |
| `npm run openapi:export`                                     | Regenerate `docs/openapi.yaml`                              |

## Project structure

```
dogear/
├── prisma/
│   ├── schema.prisma            Prisma models (client types)
│   ├── migrations/              hand-written SQL with constraints
│   ├── migrate.ts               migration runner
│   └── seed.ts                  demo data
├── src/
│   ├── app/                     pages and /api/v1 route handlers
│   ├── components/              UI components (forms, charts, covers)
│   ├── domain/                  pure business rules
│   ├── lib/                     schemas, formatting, API client
│   └── server/                  auth, HTTP layer, services, OpenAPI
├── tests/
│   ├── unit/                    domain, schemas, OpenAPI completeness
│   ├── integration/             route handlers against PostgreSQL
│   └── components/              React components in jsdom
├── e2e/                         Playwright journeys
├── docs/                        architecture, API, database, ADRs, diagrams
├── Dockerfile, docker-compose.yml
└── .github/                     CI, Dependabot, templates
```

## Testing

```bash
npm test            # 83 unit + 61 integration + 28 component tests
npm run test:e2e    # 3 Playwright tests × desktop and mobile
```

- **Unit:** progress replay, the read state machine, forecasts and targets, goal pacing, streaks,
  year stats, dates across DST and year ends, schemas, ISBNs, and a check that every route is in
  the OpenAPI document.
- **Integration:** every route handler invoked with real `Request`s against a real PostgreSQL
  database with a pinned clock: auth and rate limiting, ownership (404 for others' data),
  lifecycle rules, backdated sessions, time zones, eight concurrent logs, six concurrent
  "read again" requests, a length edit racing a log, database constraints, schema drift, and the
  seed on three different dates.
- **Components:** logging, lifecycle actions, the book form, queue reordering (with rollback on
  error), notes, sessions and charts.
- **End to end:** a new reader's journey and the demo reader's journey, failing on any browser
  console error.

Everything above passes locally and in a fresh clone. The Docker images could not be built in the
sandbox this project was created in (Docker Hub was unreachable there); the CI workflow builds
both images.

## Deployment

The `runtime` stage of the Dockerfile is Next.js's standalone server running as the unprivileged
`node` user with a health check on `/api/v1/health`; the `tools` stage runs migrations and the
optional seed. Put it behind HTTPS with `COOKIE_SECURE=true` and point `DATABASE_URL` at a managed
PostgreSQL. Details in [docs/HOW-TO.md](docs/HOW-TO.md#deploy-behind-https).

## Documentation

[docs/README.md](docs/README.md) is the index: a [tutorial](docs/TUTORIAL.md),
[how-to guides](docs/HOW-TO.md), [architecture](docs/ARCHITECTURE.md),
[decision records](docs/adr/README.md), [REST API](docs/API.md) with
[OpenAPI](docs/openapi.yaml), and the [database](docs/DATABASE.md).

## Roadmap

- ISBN lookup to fill in title, author and page count.
- Import from Goodreads/StoryGraph CSV exports.
- Reading reminders and a weekly email summary.
- Per-book reading speed in forecasts (pages an hour × time you usually read).
- Shared shelves for book clubs.
- Offline logging (installable PWA) with sync.

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) and the
[code of conduct](CODE_OF_CONDUCT.md). Security issues: see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
