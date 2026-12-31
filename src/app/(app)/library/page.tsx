import type { Metadata } from 'next';
import Link from 'next/link';
import { BookCover } from '@/components/book-cover';
import { QueueList } from '@/components/queue-list';
import { StatusBadge } from '@/components/status-badge';
import {
  ButtonLink,
  EmptyState,
  Input,
  PageHeader,
  ProgressBar,
  Select,
  cx,
} from '@/components/ui';
import { formatDate, formatPosition, plural, stars } from '@/lib/format';
import { BooksQuery } from '@/lib/schemas';
import { requireUser } from '@/server/auth/current-user';
import { listBooks, listShelves } from '@/server/services/books.service';
import { getQueue } from '@/server/services/reads.service';

export const metadata: Metadata = { title: 'Library' };

const TABS = [
  { value: undefined, label: 'All' },
  { value: 'READING', label: 'Reading' },
  { value: 'WANT_TO_READ', label: 'Up next' },
  { value: 'FINISHED', label: 'Finished' },
  { value: 'PAUSED', label: 'Paused' },
  { value: 'ABANDONED', label: 'Did not finish' },
] as const;

export default async function LibraryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const raw = await searchParams;
  const parsed = BooksQuery.safeParse({
    status: typeof raw.status === 'string' && raw.status ? raw.status : undefined,
    shelf: typeof raw.shelf === 'string' && raw.shelf ? raw.shelf : undefined,
    q: typeof raw.q === 'string' && raw.q ? raw.q : undefined,
    sort: typeof raw.sort === 'string' && raw.sort ? raw.sort : undefined,
  });
  const query = parsed.success ? parsed.data : { sort: 'recent' as const };
  const [books, shelves] = await Promise.all([listBooks(user, query), listShelves(user)]);
  const showQueue = query.status === 'WANT_TO_READ' && !query.q && !query.shelf;
  const queue = showQueue ? await getQueue(user) : [];

  const href = (status?: string) => {
    const p = new URLSearchParams();
    if (status) p.set('status', status);
    if (query.shelf) p.set('shelf', query.shelf);
    if (query.q) p.set('q', query.q);
    if (query.sort !== 'recent') p.set('sort', query.sort);
    const s = p.toString();
    return s ? `/library?${s}` : '/library';
  };

  return (
    <>
      <PageHeader
        title="Library"
        description={plural(books.length, 'book')}
        actions={
          <>
            <ButtonLink href="/shelves" variant="secondary">
              Shelves
            </ButtonLink>
            <ButtonLink href="/books/new">Add a book</ButtonLink>
          </>
        }
      />

      <nav aria-label="Filter by status" className="-mx-1 mb-4 flex gap-1 overflow-x-auto pb-1">
        {TABS.map((t) => (
          <Link
            key={t.label}
            href={href(t.value)}
            aria-current={query.status === t.value ? 'page' : undefined}
            className={cx(
              'shrink-0 rounded-full px-3 py-1.5 text-sm font-medium',
              query.status === t.value
                ? 'bg-ribbon-700 text-white'
                : 'bg-white text-stone-700 ring-1 ring-stone-200 hover:bg-stone-50',
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      <form
        method="get"
        action="/library"
        className="mb-6 grid gap-2 sm:grid-cols-[1fr_12rem_12rem_auto]"
        role="search"
      >
        {query.status ? <input type="hidden" name="status" value={query.status} /> : null}
        <label className="sr-only" htmlFor="q">
          Search title or author
        </label>
        <Input id="q" name="q" placeholder="Search title or author" defaultValue={query.q ?? ''} />
        <label className="sr-only" htmlFor="shelf">
          Shelf
        </label>
        <Select id="shelf" name="shelf" defaultValue={query.shelf ?? ''}>
          <option value="">All shelves</option>
          {shelves.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({s.bookCount})
            </option>
          ))}
        </Select>
        <label className="sr-only" htmlFor="sort">
          Sort
        </label>
        <Select id="sort" name="sort" defaultValue={query.sort}>
          <option value="recent">Recent activity</option>
          <option value="title">Title</option>
          <option value="author">Author</option>
        </Select>
        <button
          type="submit"
          className="rounded-lg bg-stone-800 px-4 py-2 text-sm font-medium text-white hover:bg-stone-900"
        >
          Apply
        </button>
      </form>

      {showQueue && queue.length ? (
        <>
          <p className="mb-3 text-sm text-stone-600">
            Your queue, in the order you plan to read it.
          </p>
          <QueueList items={queue} />
        </>
      ) : books.length === 0 ? (
        <EmptyState
          title={
            query.q || query.shelf || query.status ? 'No books match' : 'Your library is empty'
          }
        >
          {query.q || query.shelf || query.status ? (
            <Link href="/library" className="text-ribbon-700 underline">
              Clear filters
            </Link>
          ) : (
            <Link href="/books/new" className="text-ribbon-700 underline">
              Add your first book
            </Link>
          )}
        </EmptyState>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {books.map((b) => (
            <li key={b.id}>
              <Link
                href={`/books/${b.id}`}
                className="flex gap-4 rounded-2xl border border-stone-200 bg-white p-4 transition-shadow hover:shadow-md"
              >
                <BookCover title={b.title} author={b.author} color={b.coverColor} />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="font-serif text-lg leading-snug text-stone-900">{b.title}</p>
                  <p className="truncate text-sm text-stone-500">{b.author || 'Unknown author'}</p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {b.read ? <StatusBadge status={b.read.status} /> : null}
                    {b.timesFinished > 1 ? (
                      <span className="text-xs text-stone-500">read {b.timesFinished}×</span>
                    ) : null}
                  </div>
                  {b.read && (b.read.status === 'READING' || b.read.status === 'PAUSED') ? (
                    <div className="space-y-1 pt-1">
                      <ProgressBar value={b.read.percent} label={`${b.title} progress`} />
                      <p className="tnum text-xs text-stone-500">
                        {formatPosition(b.read.position, b.length, b.unit)}
                      </p>
                    </div>
                  ) : b.read?.status === 'FINISHED' && b.read.finishedOn ? (
                    <p className="text-xs text-stone-500">
                      Finished {formatDate(b.read.finishedOn)}{' '}
                      <span className="text-amber-500">{stars(b.read.rating)}</span>
                    </p>
                  ) : b.read?.status === 'ABANDONED' ? (
                    <p className="tnum text-xs text-stone-500">
                      Stopped at {formatPosition(b.read.position, b.length, b.unit)}
                    </p>
                  ) : null}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
