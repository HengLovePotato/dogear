import type { Metadata } from 'next';
import Link from 'next/link';
import { BookCover } from '@/components/book-cover';
import { DeleteButton } from '@/components/delete-button';
import { ForecastLine } from '@/components/forecast-line';
import { LogSessionForm } from '@/components/log-session-form';
import { NotesPanel } from '@/components/notes-panel';
import { ReadActions } from '@/components/read-actions';
import { SessionList } from '@/components/session-list';
import { ShelfPicker } from '@/components/shelf-picker';
import { StatusBadge } from '@/components/status-badge';
import { ButtonLink, Card, CardTitle, ProgressBar } from '@/components/ui';
import { isOpen } from '@/domain/read-status';
import { FORMAT_LABELS, formatDate, formatPosition, formatUnits, stars } from '@/lib/format';
import { requireUser } from '@/server/auth/current-user';
import { idParam } from '@/server/http/route';
import { orNotFound } from '@/server/pages';
import { getBook, listShelves } from '@/server/services/books.service';
import { todayFor } from '@/server/services/reads.service';

export const metadata: Metadata = { title: 'Book' };

export default async function BookPage({ params }: { params: Promise<{ bookId: string }> }) {
  const user = await requireUser();
  const { bookId } = await params;
  const detail = await orNotFound((async () => getBook(user, idParam(bookId, 'Book')))());
  const shelves = await listShelves(user);
  const today = todayFor(user);
  const { book, primary, reads } = detail;
  const hasOpen = reads.some((r) => isOpen(r.status));
  const active =
    primary &&
    (primary.status === 'READING' ||
      primary.status === 'PAUSED' ||
      primary.status === 'WANT_TO_READ');
  const history = reads.filter((r) => r.id !== primary?.id);

  return (
    <>
      <nav className="mb-4 text-sm">
        <Link href="/library" className="text-stone-500 hover:underline">
          ← Library
        </Link>
      </nav>

      <header className="mb-6 flex flex-col gap-5 sm:flex-row">
        <BookCover title={book.title} author={book.author} color={book.coverColor} size="lg" />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {primary ? <StatusBadge status={primary.status} /> : null}
            {detail.timesFinished > 0 ? (
              <span className="text-sm text-stone-500">
                Finished {detail.timesFinished === 1 ? 'once' : `${detail.timesFinished} times`}
              </span>
            ) : null}
          </div>
          <h1 className="font-serif text-3xl leading-tight text-stone-900">{book.title}</h1>
          <p className="text-lg text-stone-600">{book.author || 'Unknown author'}</p>
          <p className="text-sm text-stone-500">
            {[
              FORMAT_LABELS[book.format],
              formatUnits(book.length, book.unit),
              book.genre,
              book.publishedYear ? String(book.publishedYear) : '',
              book.isbn ? `ISBN ${book.isbn}` : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <ButtonLink href={`/books/${book.id}/edit`} variant="secondary">
              Edit details
            </ButtonLink>
            <DeleteButton
              path={`/books/${book.id}`}
              label="Delete book"
              confirmLabel="Delete book and its history"
              redirectTo="/library"
            />
          </div>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          <Card>
            <CardTitle>{active ? 'This read' : primary ? 'Last read' : 'Reading'}</CardTitle>
            {primary ? (
              <div className="space-y-4">
                {primary.status !== 'WANT_TO_READ' ? (
                  <div className="space-y-1.5">
                    <ProgressBar value={primary.percent} label="Progress" />
                    <p className="tnum text-sm text-stone-700">
                      {formatPosition(primary.position, book.length, book.unit)} ·{' '}
                      {Math.floor(primary.percent)}%
                      {primary.startedOn ? ` · started ${formatDate(primary.startedOn)}` : ''}
                      {primary.finishedOn ? ` · finished ${formatDate(primary.finishedOn)}` : ''}
                      {primary.abandonedOn ? ` · stopped ${formatDate(primary.abandonedOn)}` : ''}
                    </p>
                    {primary.rating ? (
                      <p className="text-amber-500" aria-label={`${primary.rating} out of 5 stars`}>
                        {stars(primary.rating)}
                      </p>
                    ) : null}
                    {primary.review ? (
                      <p className="text-stone-700 italic">“{primary.review}”</p>
                    ) : null}
                    {primary.abandonReason ? (
                      <p className="text-sm text-stone-600">Why: {primary.abandonReason}</p>
                    ) : null}
                  </div>
                ) : (
                  <p className="text-sm text-stone-600">
                    In your up-next queue. Logging a session starts it automatically.
                  </p>
                )}
                {primary.forecast ? (
                  <ForecastLine forecast={primary.forecast} unit={book.unit} today={today} />
                ) : null}
                {primary.status === 'READING' ||
                primary.status === 'PAUSED' ||
                primary.status === 'WANT_TO_READ' ? (
                  <LogSessionForm
                    readId={primary.id}
                    title={book.title}
                    unit={book.unit}
                    position={primary.position}
                    length={book.length}
                    today={today}
                    startedOn={primary.startedOn}
                  />
                ) : null}
                <ReadActions bookId={book.id} read={primary} canStartNew={!hasOpen} today={today} />
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-stone-600">Not on your list yet.</p>
                <ReadActions bookId={book.id} read={null} canStartNew today={today} />
              </div>
            )}
          </Card>

          {primary && primary.status !== 'WANT_TO_READ' ? (
            <Card>
              <CardTitle>Sessions</CardTitle>
              <SessionList sessions={primary.sessions} unit={book.unit} />
            </Card>
          ) : null}

          <Card>
            <CardTitle>Notes & quotes</CardTitle>
            <NotesPanel
              bookId={book.id}
              notes={detail.notes}
              unit={book.unit}
              length={book.length}
            />
          </Card>
        </div>

        <aside className="space-y-6">
          <Card>
            <CardTitle>Shelves</CardTitle>
            <ShelfPicker
              bookId={book.id}
              shelves={shelves}
              selected={book.shelves.map((s) => s.id)}
            />
          </Card>
          {history.length ? (
            <Card>
              <CardTitle>Earlier reads</CardTitle>
              <ul className="space-y-3 text-sm">
                {history.map((r) => (
                  <li key={r.id} className="space-y-0.5">
                    <StatusBadge status={r.status} />
                    <p className="text-stone-600">
                      {r.startedOn ? formatDate(r.startedOn) : 'Not started'}
                      {r.finishedOn ? ` → ${formatDate(r.finishedOn)}` : ''}
                      {r.abandonedOn ? ` → stopped ${formatDate(r.abandonedOn)}` : ''}
                    </p>
                    {r.rating ? <p className="text-amber-500">{stars(r.rating)}</p> : null}
                    {r.review ? <p className="text-stone-600 italic">“{r.review}”</p> : null}
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </aside>
      </div>
    </>
  );
}
