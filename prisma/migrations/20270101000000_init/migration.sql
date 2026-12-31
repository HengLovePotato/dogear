-- Dogear initial schema.
-- Hand-written to match prisma/schema.prisma, plus what Prisma's schema language can't express:
-- CHECK constraints, composite same-owner foreign keys and a partial unique index.
-- tests/integration/schema-drift.test.ts checks this file and the Prisma schema agree.

-- Enums ----------------------------------------------------------------------------------------
CREATE TYPE "book_format" AS ENUM ('PRINT', 'EBOOK', 'AUDIO');
CREATE TYPE "read_status" AS ENUM ('WANT_TO_READ', 'READING', 'PAUSED', 'FINISHED', 'ABANDONED');
CREATE TYPE "cover_color" AS ENUM ('CLARET', 'FOREST', 'NAVY', 'OCHRE', 'PLUM', 'SLATE', 'TEAL');
CREATE TYPE "note_kind" AS ENUM ('QUOTE', 'NOTE');

-- users ----------------------------------------------------------------------------------------
CREATE TABLE "users" (
    "id"            UUID         NOT NULL,
    "email"         TEXT         NOT NULL,
    "name"          TEXT         NOT NULL,
    "password_hash" TEXT         NOT NULL,
    "timezone"      TEXT         NOT NULL DEFAULT 'UTC',
    "created_at"    TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"    TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "users_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "users_email_lowercase_chk" CHECK ("email" = lower("email") AND char_length("email") BETWEEN 3 AND 254),
    CONSTRAINT "users_name_chk" CHECK (char_length(btrim("name")) BETWEEN 1 AND 80),
    CONSTRAINT "users_timezone_chk" CHECK (char_length("timezone") BETWEEN 1 AND 64)
);
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- auth_sessions --------------------------------------------------------------------------------
CREATE TABLE "auth_sessions" (
    "id"         TEXT         NOT NULL,
    "user_id"    UUID         NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "auth_sessions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "auth_sessions_user_id_fkey" FOREIGN KEY ("user_id")
        REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "auth_sessions_user_id_idx" ON "auth_sessions"("user_id");
CREATE INDEX "auth_sessions_expires_at_idx" ON "auth_sessions"("expires_at");

-- books ----------------------------------------------------------------------------------------
CREATE TABLE "books" (
    "id"             UUID          NOT NULL,
    "user_id"        UUID          NOT NULL,
    "title"          TEXT          NOT NULL,
    "author"         TEXT          NOT NULL DEFAULT '',
    "format"         "book_format" NOT NULL DEFAULT 'PRINT',
    "length"         INTEGER       NOT NULL,
    "genre"          TEXT          NOT NULL DEFAULT '',
    "published_year" INTEGER,
    "isbn"           TEXT          NOT NULL DEFAULT '',
    "cover_color"    "cover_color" NOT NULL DEFAULT 'NAVY',
    "created_at"     TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"     TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "books_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "books_user_id_fkey" FOREIGN KEY ("user_id")
        REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "books_title_chk" CHECK (char_length(btrim("title")) BETWEEN 1 AND 300),
    CONSTRAINT "books_author_chk" CHECK (char_length("author") <= 200),
    CONSTRAINT "books_length_chk" CHECK ("length" BETWEEN 1 AND 100000),
    CONSTRAINT "books_genre_chk" CHECK (char_length("genre") <= 60),
    CONSTRAINT "books_published_year_chk" CHECK ("published_year" IS NULL OR "published_year" BETWEEN 0 AND 2100),
    CONSTRAINT "books_isbn_chk" CHECK ("isbn" = '' OR "isbn" ~ '^[0-9]{9}[0-9X]$|^[0-9]{13}$')
);
-- Target of the composite (book_id, user_id) foreign keys below.
CREATE UNIQUE INDEX "books_id_user_id_key" ON "books"("id", "user_id");
CREATE INDEX "books_user_id_created_at_idx" ON "books"("user_id", "created_at");

-- reads ----------------------------------------------------------------------------------------
CREATE TABLE "reads" (
    "id"             UUID          NOT NULL,
    "book_id"        UUID          NOT NULL,
    "user_id"        UUID          NOT NULL,
    "status"         "read_status" NOT NULL DEFAULT 'WANT_TO_READ',
    "queue_position" INTEGER,
    "started_on"     DATE,
    "finished_on"    DATE,
    "abandoned_on"   DATE,
    "target_date"    DATE,
    "rating"         INTEGER,
    "review"         TEXT          NOT NULL DEFAULT '',
    "abandon_reason" TEXT          NOT NULL DEFAULT '',
    "created_at"     TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"     TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "reads_pkey" PRIMARY KEY ("id"),
    -- Composite key: a read always belongs to the same user as its book.
    CONSTRAINT "reads_book_id_user_id_fkey" FOREIGN KEY ("book_id", "user_id")
        REFERENCES "books"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "reads_user_id_fkey" FOREIGN KEY ("user_id")
        REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    -- Each status carries exactly the dates it needs (see src/domain/read-status.ts).
    CONSTRAINT "reads_status_dates_chk" CHECK (
        CASE "status"
            WHEN 'WANT_TO_READ' THEN "started_on" IS NULL AND "finished_on" IS NULL AND "abandoned_on" IS NULL
            WHEN 'READING' THEN "started_on" IS NOT NULL AND "finished_on" IS NULL AND "abandoned_on" IS NULL
            WHEN 'PAUSED' THEN "started_on" IS NOT NULL AND "finished_on" IS NULL AND "abandoned_on" IS NULL
            WHEN 'FINISHED' THEN "started_on" IS NOT NULL AND "finished_on" IS NOT NULL
                AND "abandoned_on" IS NULL AND "started_on" <= "finished_on"
            WHEN 'ABANDONED' THEN "started_on" IS NOT NULL AND "abandoned_on" IS NOT NULL
                AND "finished_on" IS NULL AND "started_on" <= "abandoned_on"
        END
    ),
    CONSTRAINT "reads_queue_position_chk" CHECK (
        "queue_position" IS NULL OR ("status" = 'WANT_TO_READ' AND "queue_position" >= 0)
    ),
    CONSTRAINT "reads_rating_chk" CHECK (
        "rating" IS NULL OR ("status" = 'FINISHED' AND "rating" BETWEEN 1 AND 5)
    ),
    CONSTRAINT "reads_review_chk" CHECK (char_length("review") <= 5000),
    CONSTRAINT "reads_abandon_reason_chk" CHECK (char_length("abandon_reason") <= 500)
);
CREATE INDEX "reads_book_id_user_id_idx" ON "reads"("book_id", "user_id");
CREATE INDEX "reads_user_id_status_idx" ON "reads"("user_id", "status");
-- At most one open read-through per book: "read again" only once the last one is closed.
CREATE UNIQUE INDEX "reads_one_open_per_book" ON "reads"("book_id")
    WHERE "status" IN ('WANT_TO_READ', 'READING', 'PAUSED');

-- reading_sessions -----------------------------------------------------------------------------
CREATE TABLE "reading_sessions" (
    "id"           UUID    NOT NULL,
    "read_id"      UUID    NOT NULL,
    "date"         DATE    NOT NULL,
    "end_position" INTEGER NOT NULL,
    "minutes"      INTEGER,
    "note"         TEXT    NOT NULL DEFAULT '',
    "created_at"   TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "reading_sessions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "reading_sessions_read_id_fkey" FOREIGN KEY ("read_id")
        REFERENCES "reads"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "reading_sessions_end_position_chk" CHECK ("end_position" BETWEEN 1 AND 100000),
    CONSTRAINT "reading_sessions_minutes_chk" CHECK ("minutes" IS NULL OR "minutes" BETWEEN 1 AND 1440),
    CONSTRAINT "reading_sessions_note_chk" CHECK (char_length("note") <= 500)
);
CREATE INDEX "reading_sessions_read_id_date_idx" ON "reading_sessions"("read_id", "date");

-- shelves --------------------------------------------------------------------------------------
CREATE TABLE "shelves" (
    "id"         UUID NOT NULL,
    "user_id"    UUID NOT NULL,
    "name"       TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "shelves_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "shelves_user_id_fkey" FOREIGN KEY ("user_id")
        REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "shelves_name_chk" CHECK (char_length(btrim("name")) BETWEEN 1 AND 40)
);
CREATE UNIQUE INDEX "shelves_id_user_id_key" ON "shelves"("id", "user_id");
CREATE INDEX "shelves_user_id_idx" ON "shelves"("user_id");
-- Shelf names are unique per user, ignoring case.
CREATE UNIQUE INDEX "shelves_user_name_key" ON "shelves"("user_id", lower("name"));

-- book_shelves ---------------------------------------------------------------------------------
CREATE TABLE "book_shelves" (
    "book_id"  UUID NOT NULL,
    "shelf_id" UUID NOT NULL,
    "user_id"  UUID NOT NULL,
    "added_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "book_shelves_pkey" PRIMARY KEY ("book_id", "shelf_id"),
    -- Both keys include user_id: a book can only go on its owner's shelves.
    CONSTRAINT "book_shelves_book_id_user_id_fkey" FOREIGN KEY ("book_id", "user_id")
        REFERENCES "books"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "book_shelves_shelf_id_user_id_fkey" FOREIGN KEY ("shelf_id", "user_id")
        REFERENCES "shelves"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "book_shelves_shelf_id_user_id_idx" ON "book_shelves"("shelf_id", "user_id");
CREATE INDEX "book_shelves_book_id_user_id_idx" ON "book_shelves"("book_id", "user_id");

-- notes ----------------------------------------------------------------------------------------
CREATE TABLE "notes" (
    "id"         UUID        NOT NULL,
    "book_id"    UUID        NOT NULL,
    "user_id"    UUID        NOT NULL,
    "kind"       "note_kind" NOT NULL DEFAULT 'NOTE',
    "page"       INTEGER,
    "text"       TEXT        NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "notes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "notes_book_id_user_id_fkey" FOREIGN KEY ("book_id", "user_id")
        REFERENCES "books"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "notes_page_chk" CHECK ("page" IS NULL OR "page" BETWEEN 1 AND 100000),
    CONSTRAINT "notes_text_chk" CHECK (char_length(btrim("text")) BETWEEN 1 AND 2000)
);
CREATE INDEX "notes_book_id_user_id_idx" ON "notes"("book_id", "user_id");

-- goals ----------------------------------------------------------------------------------------
CREATE TABLE "goals" (
    "id"           UUID    NOT NULL,
    "user_id"      UUID    NOT NULL,
    "year"         INTEGER NOT NULL,
    "target_books" INTEGER NOT NULL,
    "target_pages" INTEGER,
    "created_at"   TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"   TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "goals_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "goals_user_id_fkey" FOREIGN KEY ("user_id")
        REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "goals_year_chk" CHECK ("year" BETWEEN 2000 AND 2100),
    CONSTRAINT "goals_target_books_chk" CHECK ("target_books" BETWEEN 1 AND 500),
    CONSTRAINT "goals_target_pages_chk" CHECK ("target_pages" IS NULL OR "target_pages" BETWEEN 1 AND 1000000)
);
CREATE UNIQUE INDEX "goals_user_id_year_key" ON "goals"("user_id", "year");
