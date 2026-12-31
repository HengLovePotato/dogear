# Database

PostgreSQL 16. The Prisma schema (`prisma/schema.prisma`) is the source of truth for the client
types; the SQL in `prisma/migrations/` is the source of truth for the database and adds what
Prisma's schema language can't say. `tests/integration/schema-drift.test.ts` checks the two
agree: same tables, columns, types, nullability and enum values, plus every hand-written
constraint and index listed below.

## Entity-relationship diagram

```mermaid
erDiagram
    users ||--o{ auth_sessions : "signs in with"
    users ||--o{ books : owns
    users ||--o{ shelves : owns
    users ||--o{ goals : sets
    books ||--o{ reads : "is read in"
    reads ||--o{ reading_sessions : "is logged in"
    books ||--o{ book_shelves : "sits on"
    shelves ||--o{ book_shelves : holds
    books ||--o{ notes : "has"

    users {
        uuid id PK
        text email UK "lower-case"
        text name
        text password_hash "scrypt"
        text timezone "IANA"
    }
    auth_sessions {
        text id PK "SHA-256 of cookie token"
        uuid user_id FK
        timestamptz expires_at
    }
    books {
        uuid id PK
        uuid user_id FK
        text title
        text author
        book_format format "PRINT | EBOOK | AUDIO"
        int length "pages or minutes"
        text genre
        int published_year
        text isbn "check digit validated"
        cover_color cover_color
    }
    reads {
        uuid id PK
        uuid book_id FK "with user_id: composite FK"
        uuid user_id FK
        read_status status
        int queue_position "WANT_TO_READ only"
        date started_on
        date finished_on
        date abandoned_on
        date target_date
        int rating "1-5, FINISHED only"
        text review
        text abandon_reason
    }
    reading_sessions {
        uuid id PK
        uuid read_id FK
        date date "reader's local date"
        int end_position "page or minute reached"
        int minutes "time spent, optional"
        text note
    }
    shelves {
        uuid id PK
        uuid user_id FK
        text name "unique per user, any case"
    }
    book_shelves {
        uuid book_id PK
        uuid shelf_id PK
        uuid user_id "both FKs include it"
    }
    notes {
        uuid id PK
        uuid book_id FK
        uuid user_id
        note_kind kind "QUOTE | NOTE"
        int page
        text text
    }
    goals {
        uuid id PK
        uuid user_id FK
        int year UK "with user_id"
        int target_books
        int target_pages
    }
```

<sub>Source: [diagrams/erd.mmd](diagrams/erd.mmd) · rendered: [diagrams/erd.svg](diagrams/erd.svg)</sub>

## Tables

| Table              | Purpose                      | Notes                                                                   |
| ------------------ | ---------------------------- | ----------------------------------------------------------------------- |
| `users`            | Readers                      | `email` stored lower-case; `timezone` is an IANA name                   |
| `auth_sessions`    | Sign-in sessions             | `id` is the SHA-256 of the cookie token, never the token                |
| `books`            | The library                  | `length` is pages for PRINT/EBOOK, minutes for AUDIO                    |
| `reads`            | One read-through of a book   | status + the dates that status needs; queue position while WANT_TO_READ |
| `reading_sessions` | "By the end I was on page N" | units read are derived by replay, not stored                            |
| `shelves`          | Reader-defined groups        | name unique per reader, ignoring case                                   |
| `book_shelves`     | Book ↔ shelf                 | composite keys include `user_id`                                        |
| `notes`            | Quotes and notes             | optional page (or minute)                                               |
| `goals`            | Yearly targets               | one per reader per year                                                 |

## Constraints that encode business rules

| Constraint                                              | Rule                                                                                                                                 |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `reads_status_dates_chk`                                | WANT_TO_READ has no dates; READING/PAUSED have `started_on` only; FINISHED has started ≤ finished; ABANDONED has started ≤ abandoned |
| `reads_one_open_per_book` (partial unique index)        | At most one WANT_TO_READ/READING/PAUSED read per book — makes "read again" race-safe                                                 |
| `reads_rating_chk`                                      | Ratings 1–5, only on FINISHED reads                                                                                                  |
| `reads_queue_position_chk`                              | Queue position only while WANT_TO_READ                                                                                               |
| `reads_book_id_user_id_fkey` (composite)                | A read belongs to the same user as its book                                                                                          |
| `book_shelves_*_user_id_fkey` (composite, ×2)           | A book can only sit on its owner's shelves                                                                                           |
| `notes_book_id_user_id_fkey` (composite)                | A note belongs to its book's owner                                                                                                   |
| `shelves_user_name_key` (unique on `lower(name)`)       | No two shelves called "Sci-fi" and "sci-fi"                                                                                          |
| `books_isbn_chk`                                        | Empty, 10 characters (last may be X) or 13 digits; the check digit itself is validated in the app                                    |
| `books_length_chk`, `reading_sessions_end_position_chk` | 1–100,000                                                                                                                            |
| `reading_sessions_minutes_chk`                          | Time spent 1–1440 minutes                                                                                                            |
| `goals_*_chk`                                           | Year 2000–2100, 1–500 books, optional 1–1,000,000 pages                                                                              |
| `users_email_lowercase_chk`, text length checks         | Defence in depth behind Zod validation                                                                                               |

Rules that span rows (a session's end position can't exceed the book's length; the length can't
be cut below logged progress) are enforced in the services under row locks; see
[ADR 0004](adr/0004-row-locks-serialise-writes-per-read.md).

## Indexes

| Index                                                    | Serves                                 |
| -------------------------------------------------------- | -------------------------------------- |
| `books (user_id, created_at)`                            | library listing                        |
| `reads (user_id, status)`                                | Today, queue, reads by status          |
| `reads (book_id, user_id)`                               | a book's reads; backs the composite FK |
| `reading_sessions (read_id, date)`                       | replaying a read                       |
| `book_shelves (shelf_id, user_id)`, `(book_id, user_id)` | shelf filter; composite FKs            |
| `notes (book_id, user_id)`                               | a book's notes                         |
| `goals (user_id, year)` unique                           | one goal per year                      |
| `auth_sessions (user_id)`, `(expires_at)`                | sign-out everywhere, expiry clean-up   |

The drift test also asserts that every foreign key has an index starting with its column.

## Migrations

Migrations are plain SQL in Prisma's folder format (`prisma/migrations/<timestamp>_<name>/migration.sql`)
and are applied by `prisma/migrate.ts`:

- in name order, each in its own transaction, under a PostgreSQL advisory lock;
- recorded in `_prisma_migrations` with the same SHA-256 checksum Prisma uses, so
  `prisma migrate deploy` and this runner are interchangeable;
- an applied migration whose file changed is refused (create a new migration instead).

```bash
npm run db:migrate   # apply pending migrations to DATABASE_URL
npm run db:reset     # drop the public schema and re-apply (development only)
npm run db:seed      # reset the two demo accounts
```

Why a small runner rather than `prisma migrate deploy`: the runtime and CI then need no native
schema engine download ([ADR 0002](adr/0002-prisma-client-with-plain-sql-migrations.md)).

### Adding a migration

1. Change `prisma/schema.prisma`.
2. Write `prisma/migrations/<UTC timestamp>_<name>/migration.sql` by hand (or generate it with
   `npx prisma migrate dev --create-only` if you have a shadow database) and add any constraints.
3. Run `npm run db:migrate` and `npm run test:integration`; the drift test tells you if the SQL
   and the schema disagree. Update its constraint list when you add one.
