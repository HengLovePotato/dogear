# Architecture

This document explains how Dogear is built and why. It follows the [C4 model](https://c4model.com/)
from the outside in: context, containers, components, then the flows that matter. Decisions with
real alternatives are recorded as ADRs in [adr/](adr/README.md).

## Goals and constraints

- **Correct progress, whatever order you log in.** Readers log late, log twice from two devices,
  go back to re-read a chapter and delete mistakes. Pages read must never be counted twice or
  lost.
- **Honest forecasts and goals.** A forecast should include the days you don't read; a yearly
  goal should be judged against the calendar in the reader's own time zone.
- **One deployable.** A personal tool should run with `docker compose up` and one Node process.
- **Rules in two places, on purpose.** Business rules live in a pure, unit-tested domain layer;
  the database enforces the invariants that must never be broken (CHECK constraints, composite
  same-owner keys, a partial unique index).

## Context (C4 level 1)

```mermaid
flowchart TB
    reader["<b>Reader</b><br/>[Person]<br/>Reads several books at once and<br/>wants to know where they are"]
    dogear["<b>Dogear</b><br/>[Software system]<br/>Tracks reads and sessions, forecasts<br/>finish dates, paces yearly goals"]
    reader -- "Uses in a browser<br/>[HTTPS]" --> dogear
    classDef person fill:#4a1322,stroke:#4a1322,color:#fff
    classDef system fill:#9e2f4a,stroke:#82243c,color:#fff
    class reader person
    class dogear system
```

<sub>Source: [diagrams/c4-context.mmd](diagrams/c4-context.mmd) · rendered: [diagrams/c4-context.svg](diagrams/c4-context.svg)</sub>

A reader uses Dogear in a browser. There are no outside systems: covers are generated, not
fetched, and nothing is sent anywhere else.

## Containers (C4 level 2)

```mermaid
flowchart TB
    reader["<b>Reader</b><br/>[Person]"]
    subgraph dogear["Dogear [Software system]"]
        web["<b>Web app + REST API</b><br/>[Container: Next.js 16, Node 22]<br/>Server-rendered pages, client islands,<br/>/api/v1 route handlers, services"]
        migrate["<b>Migrate &amp; seed</b><br/>[Container: one-shot, tsx]<br/>Applies SQL migrations,<br/>resets demo accounts"]
        db[("<b>Database</b><br/>[Container: PostgreSQL 16]<br/>Books, reads, sessions,<br/>shelves, notes, goals")]
    end
    reader -- "HTML + JSON<br/>[HTTPS, session cookie]" --> web
    web -- "SQL via Prisma Client<br/>[TCP 5432]" --> db
    migrate -- "DDL + seed rows<br/>[TCP 5432]" --> db
    classDef person fill:#4a1322,stroke:#4a1322,color:#fff
    classDef container fill:#9e2f4a,stroke:#82243c,color:#fff
    classDef store fill:#3d4a57,stroke:#3d4a57,color:#fff
    class reader person
    class web,migrate container
    class db store
```

<sub>Source: [diagrams/c4-container.mmd](diagrams/c4-container.mmd) · rendered: [diagrams/c4-container.svg](diagrams/c4-container.svg)</sub>

| Container          | Technology                                 | Responsibility                                                                                                 |
| ------------------ | ------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| Web app + REST API | Next.js 16 (App Router), React 19, Node 22 | Server-rendered pages, client components for interaction, `/api/v1` route handlers, services and domain logic  |
| Migrate & seed     | `tsx prisma/migrate.ts`, `prisma/seed.ts`  | Applies SQL migrations in order (recorded in Prisma's `_prisma_migrations` table) and resets the demo accounts |
| Database           | PostgreSQL 16                              | All state; enforces the invariants listed in [DATABASE.md](DATABASE.md)                                        |

The web UI and the API are one process (see
[ADR 0001](adr/0001-nextjs-full-stack-in-one-deployable.md)). Pages call services directly on the
server; client components call the same services through the REST API, so every mutation goes
through one validated path.

## Components (C4 level 3)

```mermaid
flowchart TB
    browser["Browser"]
    subgraph web["Web app + REST API [Next.js]"]
        pages["<b>Pages</b><br/>src/app/(app), (auth)<br/>Server components"]
        islands["<b>Client components</b><br/>src/components<br/>Forms, queue, notes"]
        routes["<b>Route handlers</b><br/>src/app/api/v1<br/>authed() / open() wrappers"]
        http["<b>HTTP layer</b><br/>src/server/http<br/>Zod parsing, errors, CSRF origin check"]
        auth["<b>Auth</b><br/>src/server/auth<br/>scrypt, hashed session tokens"]
        services["<b>Services</b><br/>src/server/services<br/>books, reads, insights"]
        domain["<b>Domain (pure)</b><br/>src/domain<br/>progress replay, read states,<br/>pace, goal, streaks, stats"]
        prisma["<b>Prisma Client</b><br/>src/server/db.ts<br/>pg driver adapter"]
    end
    db[("PostgreSQL")]
    browser --> pages
    browser --> islands
    islands -- "fetch /api/v1" --> routes
    pages -- "direct calls" --> services
    routes --> http
    routes --> auth
    routes --> services
    services --> domain
    services --> prisma
    auth --> prisma
    prisma --> db
```

<sub>Source: [diagrams/c4-component.mmd](diagrams/c4-component.mmd) · rendered: [diagrams/c4-component.svg](diagrams/c4-component.svg)</sub>

| Layer             | Folder                                                | Notes                                                                                                                    |
| ----------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Pages             | `src/app/(app)`, `src/app/(auth)`, `src/app/page.tsx` | Server components. `requireUser()` redirects to `/login` without a session.                                              |
| Client components | `src/components`                                      | Forms and interactive pieces. They call `/api/v1` with `src/lib/api-client.ts` and then `router.refresh()`.              |
| Route handlers    | `src/app/api/v1/**/route.ts`                          | Thin: parse with Zod, call a service, return JSON. Wrapped by `authed()` / `open()`.                                     |
| HTTP layer        | `src/server/http`                                     | JSON error envelope, 415/400/422 handling, same-origin check on writes, UUID path guard.                                 |
| Auth              | `src/server/auth`                                     | scrypt password hashes, 256-bit session tokens stored as SHA-256, in-memory sign-in rate limit.                          |
| Services          | `src/server/services`                                 | Transactions, row locks, ownership checks, mapping rows to API shapes.                                                   |
| Domain            | `src/domain`                                          | Pure functions, no I/O: progress replay, read state machine, pace and forecast, goal pacing, streaks, year stats, dates. |
| Data access       | `src/server/db.ts`                                    | One Prisma Client per process with the `pg` driver adapter.                                                              |

### Frontend structure

```
src/app/
  page.tsx                 landing (redirects to /today when signed in)
  (auth)/login, register   sign-in pages
  (app)/layout.tsx         app shell: top nav, bottom tab bar on phones
  (app)/today              currently reading, quick log, streak, goal, up next
  (app)/library            status tabs, search, shelf filter, reorderable queue
  (app)/books/new, [bookId], [bookId]/edit
  (app)/goals              yearly goal, cumulative pace chart, finished books
  (app)/stats              year in reading
  (app)/shelves, settings
src/components/            client and presentational components (forms, charts, covers)
```

Server components read data directly through services, so a page renders with its data in the
first response. Client components hold only form state; after a successful write they ask the
router to refresh, which re-runs the server components with fresh data.

## Key flows

### Signing in

```mermaid
sequenceDiagram
    autonumber
    actor R as Reader
    participant B as Browser
    participant A as POST /api/v1/auth/login
    participant S as auth.service
    participant DB as PostgreSQL
    R->>B: email + password
    B->>A: JSON body
    A->>A: Zod validation, same-origin check
    A->>S: login(input, client IP)
    S->>S: rate limit (email + IP, 15 min window)
    S->>DB: SELECT user by email
    S->>S: scrypt verify (dummy hash if no user)
    alt wrong password
        S-->>A: 401 INVALID_CREDENTIALS (failure counted)
        A-->>B: 401
    else ok
        S->>S: 256-bit random token
        S->>DB: INSERT auth_sessions(id = SHA-256(token))
        S-->>A: user, token, expiry
        A-->>B: 200 + Set-Cookie dogear_session (HttpOnly, SameSite=Lax)
    end
    Note over B,DB: Later requests: cookie → SHA-256 → auth_sessions lookup, expired rows are deleted on sight
```

<sub>Source: [diagrams/sequence-auth.mmd](diagrams/sequence-auth.mmd) · rendered: [diagrams/sequence-auth.svg](diagrams/sequence-auth.svg)</sub>

### Logging a session

```mermaid
sequenceDiagram
    autonumber
    actor R as Reader
    participant F as LogSessionForm
    participant H as POST /reads/{id}/sessions
    participant S as reads.service
    participant D as domain/progress
    participant DB as PostgreSQL
    R->>F: "I'm on page 472"
    F->>H: { endPosition: 472, date, minutes, note }
    H->>S: logSession(user, readId, input)
    S->>DB: BEGIN
    S->>DB: SELECT … FOR UPDATE OF reads FOR SHARE OF books
    Note over S,DB: concurrent logs on this read wait here until COMMIT
    S->>S: status open? date ≤ today and ≥ started_on?
    S->>DB: SELECT sessions of the read
    S->>D: resolveEndPosition(input, sessions, date, length)
    alt not ahead or past the end
        D-->>S: NOT_AHEAD / PAST_END
        S-->>H: 422 with the position
    else ok
        S->>DB: INSERT reading_sessions
        S->>DB: UPDATE reads SET status = READING (auto-start / resume)
        S->>D: replay(all sessions) → position, units, forecast
        S->>DB: COMMIT
        S-->>H: session, read detail, reachedEnd
        H-->>F: 201
        F-->>R: "Logged 20 pages" (or "Mark as finished?")
    end
```

<sub>Source: [diagrams/sequence-log-session.mmd](diagrams/sequence-log-session.mmd) · rendered: [diagrams/sequence-log-session.svg](diagrams/sequence-log-session.svg)</sub>

Every write that depends on a read's current state runs in one transaction that first takes
`SELECT … FOR UPDATE OF reads FOR SHARE OF books`. Two devices logging at the same moment are
serialised, and a concurrent edit to the book's length (which locks the book `FOR UPDATE`) can
never slip underneath a session being saved. The integration suite fires eight logs at once and
checks they end at 10, 20 … 80 pages
([ADR 0004](adr/0004-row-locks-serialise-writes-per-read.md)).

### Read lifecycle

```mermaid
stateDiagram-v2
    direction LR
    [*] --> WANT_TO_READ: add to up next
    [*] --> READING: add as reading now
    [*] --> FINISHED: record a past read
    WANT_TO_READ --> READING: start / log a session
    READING --> PAUSED: pause
    PAUSED --> READING: resume / log a session
    READING --> FINISHED: finish
    PAUSED --> FINISHED: finish
    READING --> ABANDONED: did not finish
    PAUSED --> ABANDONED: did not finish
    FINISHED --> READING: reopen
    ABANDONED --> READING: pick back up
    note right of FINISHED
        "Read again" creates a new read.
        One open read per book
        (partial unique index).
    end note
```

<sub>Source: [diagrams/state-read.mmd](diagrams/state-read.mmd) · rendered: [diagrams/state-read.svg](diagrams/state-read.svg)</sub>

The transitions live in `src/domain/read-status.ts`; the service rejects anything else with
`409 INVALID_TRANSITION` and lists the allowed actions. The database backs this up with
`reads_status_dates_chk` (each status carries exactly the dates it needs) and the partial unique
index `reads_one_open_per_book`, which makes "read again" race-safe.

## Data flow

```mermaid
flowchart LR
    reader(["Reader"])
    dogear["0. Dogear<br/>reading tracker"]
    db[("Dogear database")]
    reader -- "sign-up / sign-in details" --> dogear
    reader -- "books, sessions, finishes,<br/>shelves, notes, goals" --> dogear
    dogear -- "session cookie" --> reader
    dogear -- "progress, forecasts, goal pace,<br/>streaks, stats" --> reader
    dogear -- "rows to store" --> db
    db -- "stored history" --> dogear
```

<sub>Source: [diagrams/dfd-level0.mmd](diagrams/dfd-level0.mmd) · rendered: [diagrams/dfd-level0.svg](diagrams/dfd-level0.svg)</sub>

```mermaid
flowchart LR
    reader(["Reader"])
    p1["1.0 Authenticate"]
    p2["2.0 Manage library<br/>books, shelves, notes"]
    p3["3.0 Track reads<br/>state machine, queue"]
    p4["4.0 Log sessions<br/>row lock + replay"]
    p5["5.0 Compute insights<br/>forecast, goal,<br/>streak, stats"]
    d1[("D1 users,<br/>auth_sessions")]
    d2[("D2 books, shelves,<br/>book_shelves, notes")]
    d3[("D3 reads")]
    d4[("D4 reading_sessions")]
    d5[("D5 goals")]

    reader -- "credentials" --> p1
    reader -- "book details, shelves, notes" --> p2
    reader -- "lifecycle actions, queue order" --> p3
    reader -- "page reached / pages read" --> p4
    reader <-- "goal targets in,<br/>today, pace, stats out" --> p5

    p1 <--> d1
    p2 <--> d2
    p3 <--> d3
    p3 -- "remaining pages on finish" --> d4
    p4 -- "lock, status" --> d3
    p4 -- "book length" --> d2
    p4 -- "new session" --> d4
    p5 <-- "goals" --> d5
    p5 <-- "reads + sessions replayed" --> d4
```

<sub>Source: [diagrams/dfd-level1.mmd](diagrams/dfd-level1.mmd) · rendered: [diagrams/dfd-level1.svg](diagrams/dfd-level1.svg)</sub>

Nothing derived is stored. Position, pages per day, forecasts, goal pace, streaks and stats are
replayed from `reading_sessions` on every request
([ADR 0003](adr/0003-progress-as-replayed-positions.md)).

## Business logic in brief

| Rule                                                                                                            | Where                    |
| --------------------------------------------------------------------------------------------------------------- | ------------------------ |
| Units read = `max(0, end − furthest so far)`, replayed by (date, entry time)                                    | `src/domain/progress.ts` |
| "I read 30 pages" is added to the position as of the session's date                                             | `resolveEndPosition`     |
| Forecast pace = units over the last 14 calendar days (or since start); today counts as available until you read | `src/domain/pace.ts`     |
| Finish-by target: units a day needed over the days left; ON_TRACK / BEHIND / OVERDUE / DONE                     | `src/domain/pace.ts`     |
| Goal: expected = target × day-of-year ÷ days-in-year; within ±0.5 books is "on pace"                            | `src/domain/goal.ts`     |
| Streak: consecutive local days with reading; today doesn't break it until midnight                              | `src/domain/streaks.ts`  |
| Finishing logs the unlogged remainder on the finish date (optional)                                             | `reads.service.ts`       |

## Cross-cutting concerns

- **Validation.** Zod schemas in `src/lib/schemas.ts` are shared by route handlers, forms and the
  OpenAPI document. Errors come back as `{ error: { code, message, details } }` with field errors
  for 422.
- **Authorisation.** Every query is scoped by `user_id`; another reader's ids answer 404, never
  403, so ids can't be probed. Composite foreign keys stop cross-owner links even if a service bug
  tried to create one.
- **Security.** HttpOnly, SameSite=Lax session cookie (Secure in production); only a SHA-256 of
  the token is stored; writes with a foreign `Origin` are rejected; scrypt (N=2¹⁷) passwords; a
  constant-time comparison against a dummy hash for unknown emails; failed sign-ins limited per
  email + IP; security headers in `next.config.ts`.
- **Time.** All "today" logic uses the reader's IANA time zone via `localDate()`. The server clock
  goes through `src/server/clock.ts` so tests can pin it.
- **Accessibility.** Labelled controls, `role="status"`/`alert` messages, keyboard-reachable chart
  bars with text descriptions and table views, `prefers-reduced-motion` respected.
- **Observability.** Unhandled errors are logged with `console.error` and return a generic 500.
  `/api/v1/health` checks the database.

## Deployment

```mermaid
flowchart TB
    subgraph host["Docker host (docker compose up)"]
        subgraph net["compose network"]
            web["<b>web</b><br/>node:22-bookworm-slim<br/>.next/standalone server.js<br/>port 3000, user node,<br/>healthcheck /api/v1/health"]
            migrate["<b>migrate</b> (one-shot)<br/>tools stage<br/>tsx prisma/migrate.ts<br/>+ seed when SEED_DEMO=true"]
            db[("<b>db</b><br/>postgres:16-alpine<br/>volume db-data")]
        end
    end
    user["Browser"] -- "http://localhost:3000" --> web
    migrate -- "runs first,<br/>exits 0" --> db
    web -- "starts after migrate<br/>completes" --> db
```

<sub>Source: [diagrams/deployment.mmd](diagrams/deployment.mmd) · rendered: [diagrams/deployment.svg](diagrams/deployment.svg)</sub>

`docker compose up --build` starts PostgreSQL, runs the one-shot `migrate` service (migrations,
then the demo seed unless `SEED_DEMO=false`) and starts the `web` container once migrations have
finished. The runtime image is Next.js's standalone output running as the unprivileged `node`
user with a health check. Behind HTTPS, set `COOKIE_SECURE=true`.

## Known limitations

- The sign-in rate limiter is in memory, so it is per process; several instances would need a
  shared store.
- Insights replay every session on each request. That is milliseconds for thousands of sessions;
  a very large history would want a cached daily roll-up.
- There is no password reset or email verification (no outgoing email at all).
- Books are entered by hand; there is no ISBN lookup against an outside catalogue.
- The Docker images were not built in the sandbox this was written in (Docker Hub was not
  reachable); CI builds both images on every push.
