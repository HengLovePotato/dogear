/**
 * Drift check between prisma/schema.prisma (what the Prisma Client expects) and the database built
 * from prisma/migrations (what actually exists). It parses the schema file directly, so it needs
 * no Prisma engine binaries and runs anywhere the integration tests run.
 */
import { readFileSync } from 'node:fs';
import { prisma } from '@/server/db';

interface Field {
  column: string;
  type: string;
  optional: boolean;
}

function parseSchema(source: string) {
  const enums = new Map<string, { db: string; values: string[] }>();
  for (const m of source.matchAll(/^enum (\w+) \{([\s\S]*?)^\}/gm)) {
    const body = m[2]!;
    const values = body
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => /^[A-Z_]+$/.test(l));
    enums.set(m[1]!, { db: body.match(/@@map\("(\w+)"\)/)?.[1] ?? m[1]!, values });
  }
  const modelNames = [...source.matchAll(/^model (\w+) \{/gm)].map((m) => m[1]!);
  const models = new Map<string, { table: string; fields: Field[] }>();
  for (const m of source.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)) {
    const body = m[2]!;
    const fields: Field[] = [];
    for (const line of body.split('\n')) {
      const f = line.trim().match(/^(\w+)\s+(\w+)(\?|\[\])?(.*)$/);
      if (!f || line.trim().startsWith('@@') || line.trim().startsWith('//')) continue;
      const [, name, type, modifier, rest] = f;
      if (modelNames.includes(type!) || modifier === '[]') continue; // relation fields
      fields.push({
        column: rest!.match(/@map\("(\w+)"\)/)?.[1] ?? name!,
        type: type!,
        optional: modifier === '?',
      });
    }
    models.set(m[1]!, { table: body.match(/@@map\("(\w+)"\)/)?.[1] ?? m[1]!, fields });
  }
  return { enums, models };
}

const TYPE_FAMILY: Record<string, string[]> = {
  String: ['text', 'uuid'],
  Int: ['integer'],
  Boolean: ['boolean'],
  DateTime: ['timestamp with time zone', 'date'],
};

describe('schema drift', () => {
  const { enums, models } = parseSchema(readFileSync('prisma/schema.prisma', 'utf8'));

  afterAll(() => prisma.$disconnect());

  it('has every model table with exactly the expected columns, types and nullability', async () => {
    const columns = await prisma.$queryRaw<
      Array<{
        table_name: string;
        column_name: string;
        data_type: string;
        udt_name: string;
        is_nullable: string;
      }>
    >`SELECT table_name, column_name, data_type, udt_name, is_nullable
        FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name <> '_prisma_migrations'`;
    const tables = new Set(columns.map((c) => c.table_name));
    expect([...tables].sort()).toEqual([...models.values()].map((m) => m.table).sort());

    for (const model of models.values()) {
      const actual = columns.filter((c) => c.table_name === model.table);
      expect(actual.map((c) => c.column_name).sort(), model.table).toEqual(
        model.fields.map((f) => f.column).sort(),
      );
      for (const field of model.fields) {
        const col = actual.find((c) => c.column_name === field.column)!;
        expect(col.is_nullable === 'YES', `${model.table}.${field.column} nullability`).toBe(
          field.optional,
        );
        const e = enums.get(field.type);
        if (e) expect(col.udt_name, `${model.table}.${field.column} enum`).toBe(e.db);
        else
          expect(TYPE_FAMILY[field.type], `${model.table}.${field.column} type`).toContain(
            col.data_type,
          );
      }
    }
  });

  it('has matching enum types and values', async () => {
    const rows = await prisma.$queryRaw<Array<{ typname: string; label: string }>>`
      SELECT t.typname, e.enumlabel AS label
        FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid
       ORDER BY t.typname, e.enumsortorder`;
    for (const e of enums.values()) {
      expect(rows.filter((r) => r.typname === e.db).map((r) => r.label)).toEqual(e.values);
    }
  });

  it('keeps the partial unique index on open reads and the case-insensitive shelf names', async () => {
    const rows = await prisma.$queryRaw<Array<{ indexname: string; indexdef: string }>>`
      SELECT indexname, indexdef FROM pg_indexes
       WHERE schemaname = 'public' AND indexname IN ('reads_one_open_per_book', 'shelves_user_name_key')
       ORDER BY indexname`;
    expect(rows.map((r) => r.indexname)).toEqual([
      'reads_one_open_per_book',
      'shelves_user_name_key',
    ]);
    expect(rows[0]!.indexdef).toMatch(/UNIQUE.*WHERE.*WANT_TO_READ.*READING.*PAUSED/);
    expect(rows[1]!.indexdef).toMatch(/UNIQUE.*lower\(name\)/);
  });

  it('keeps the composite same-owner foreign keys', async () => {
    const rows = await prisma.$queryRaw<Array<{ conname: string; cols: number }>>`
      SELECT conname, array_length(conkey, 1) AS cols FROM pg_constraint
       WHERE contype = 'f' AND connamespace = 'public'::regnamespace AND array_length(conkey, 1) = 2
       ORDER BY conname`;
    expect(rows.map((r) => r.conname)).toEqual([
      'book_shelves_book_id_user_id_fkey',
      'book_shelves_shelf_id_user_id_fkey',
      'notes_book_id_user_id_fkey',
      'reads_book_id_user_id_fkey',
    ]);
  });

  it('keeps the hand-written CHECK constraints', async () => {
    const rows = await prisma.$queryRaw<Array<{ conname: string }>>`
      SELECT conname FROM pg_constraint WHERE contype = 'c' AND connamespace = 'public'::regnamespace`;
    expect(rows.map((r) => r.conname).sort()).toEqual([
      'books_author_chk',
      'books_genre_chk',
      'books_isbn_chk',
      'books_length_chk',
      'books_published_year_chk',
      'books_title_chk',
      'goals_target_books_chk',
      'goals_target_pages_chk',
      'goals_year_chk',
      'notes_page_chk',
      'notes_text_chk',
      'reading_sessions_end_position_chk',
      'reading_sessions_minutes_chk',
      'reading_sessions_note_chk',
      'reads_abandon_reason_chk',
      'reads_queue_position_chk',
      'reads_rating_chk',
      'reads_review_chk',
      'reads_status_dates_chk',
      'shelves_name_chk',
      'users_email_lowercase_chk',
      'users_name_chk',
      'users_timezone_chk',
    ]);
  });

  it('has an index or key for every foreign key', async () => {
    const rows = await prisma.$queryRaw<Array<{ table: string; column: string }>>`
      SELECT c.conrelid::regclass::text AS table, a.attname AS column
        FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
       WHERE c.contype = 'f' AND c.connamespace = 'public'::regnamespace
         AND NOT EXISTS (
           SELECT 1 FROM pg_index i
            WHERE i.indrelid = c.conrelid AND i.indkey[0] = c.conkey[1])`;
    expect(rows).toEqual([]);
  });
});
