import type { Metadata } from 'next';
import Link from 'next/link';
import { BookCover } from '@/components/book-cover';
import { ForecastLine } from '@/components/forecast-line';
import { GoalSummary } from '@/components/goal-summary';
import { LogSessionForm } from '@/components/log-session-form';
import { StatusBadge } from '@/components/status-badge';
import { ButtonLink, Card, CardTitle, EmptyState, PageHeader, ProgressBar } from '@/components/ui';
import { WeekBars } from '@/components/week-bars';
import { formatDate, formatPosition, formatUnits, plural, relativeDay, stars } from '@/lib/format';
import { requireUser } from '@/server/auth/current-user';
import { getToday } from '@/server/services/insights.service';

export const metadata: Metadata = { title: 'Today' };

const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default async function TodayPage() {
  const user = await requireUser();
  const t = await getToday(user);
  const weekday = WEEKDAY[new Date(`${t.today}T00:00:00Z`).getUTCDay()];

  return (
    <>
      <PageHeader
        eyebrow={`${weekday}, ${formatDate(t.today)}`}
        title={`Hello, ${user.name}`}
        description={
          t.todayTotals.pages || t.todayTotals.audioMinutes
            ? `Today so far: ${[
                t.todayTotals.pages ? formatUnits(t.todayTotals.pages, 'pages') : '',
                t.todayTotals.audioMinutes
                  ? `${formatUnits(t.todayTotals.audioMinutes, 'minutes')} listened`
                  : '',
              ]
                .filter(Boolean)
                .join(' and ')}.`
            : 'Nothing logged yet today.'
        }
        actions={<ButtonLink href="/books/new">Add a book</ButtonLink>}
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <section aria-labelledby="reading-heading" className="space-y-4">
          <h2
            id="reading-heading"
            className="text-sm font-semibold tracking-wide text-stone-500 uppercase"
          >
            Currently reading
          </h2>
          {t.reading.length === 0 ? (
            <EmptyState title="Nothing on the go">
              Start something from{' '}
              <Link className="text-ribbon-700 underline" href="/library?status=WANT_TO_READ">
                your queue
              </Link>{' '}
              or{' '}
              <Link className="text-ribbon-700 underline" href="/books/new">
                add a book
              </Link>
              .
            </EmptyState>
          ) : (
            t.reading.map((r) => (
              <Card key={r.id} className="space-y-4" aria-label={r.book.title}>
                <div className="flex gap-4">
                  <Link href={`/books/${r.book.id}`} className="shrink-0">
                    <BookCover
                      title={r.book.title}
                      author={r.book.author}
                      color={r.book.coverColor}
                    />
                  </Link>
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          href={`/books/${r.book.id}`}
                          className="font-serif text-lg leading-snug text-stone-900 hover:underline"
                        >
                          {r.book.title}
                        </Link>
                        <p className="text-sm text-stone-500">{r.book.author}</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {r.readToday ? (
                          <span className="text-xs font-medium text-emerald-700">✓ Read today</span>
                        ) : null}
                        <StatusBadge status={r.status} />
                      </div>
                    </div>
                    <ProgressBar value={r.percent} label={`${r.book.title} progress`} />
                    <p className="tnum text-sm text-stone-700">
                      {formatPosition(r.position, r.book.length, r.book.unit)} ·{' '}
                      {Math.floor(r.percent)}%
                    </p>
                    {r.forecast ? (
                      <ForecastLine forecast={r.forecast} unit={r.book.unit} today={t.today} />
                    ) : null}
                  </div>
                </div>
                <LogSessionForm
                  readId={r.id}
                  title={r.book.title}
                  unit={r.book.unit}
                  position={r.position}
                  length={r.book.length}
                  today={t.today}
                  startedOn={r.startedOn}
                />
              </Card>
            ))
          )}
        </section>

        <aside className="space-y-4">
          <Card>
            <CardTitle>Streak</CardTitle>
            <p className="tnum text-3xl font-semibold text-stone-900">
              {plural(t.streak.current, 'day')}
            </p>
            <p className="mt-1 text-sm text-stone-600">
              {t.streak.current === 0
                ? 'Read a page today to start one.'
                : t.streak.readToday
                  ? 'Today counts. See you tomorrow.'
                  : 'Read today to keep it going.'}
              {t.streak.longest > t.streak.current
                ? ` Best: ${plural(t.streak.longest, 'day')}.`
                : ''}
            </p>
            <div className="mt-4">
              <WeekBars days={t.last7} />
            </div>
          </Card>

          <Card>
            <CardTitle
              action={
                <Link href="/goals" className="text-ribbon-700 text-sm hover:underline">
                  Details
                </Link>
              }
            >
              {t.today.slice(0, 4)} goal
            </CardTitle>
            {t.goal ? (
              <GoalSummary pace={t.goal} />
            ) : (
              <p className="text-sm text-stone-600">
                {plural(t.finishedThisYear, 'book')} finished this year.{' '}
                <Link href="/goals" className="text-ribbon-700 underline">
                  Set a goal
                </Link>
              </p>
            )}
          </Card>

          <Card>
            <CardTitle
              action={
                t.queueLength > t.upNext.length ? (
                  <Link
                    href="/library?status=WANT_TO_READ"
                    className="text-ribbon-700 text-sm hover:underline"
                  >
                    All {t.queueLength}
                  </Link>
                ) : undefined
              }
            >
              Up next
            </CardTitle>
            {t.upNext.length === 0 ? (
              <p className="text-sm text-stone-600">Your queue is empty.</p>
            ) : (
              <ol className="space-y-2">
                {t.upNext.map((q, i) => (
                  <li key={q.id} className="flex items-center gap-3">
                    <span className="tnum w-4 text-right text-sm text-stone-400">{i + 1}</span>
                    <BookCover
                      title={q.book.title}
                      author={q.book.author}
                      color={q.book.coverColor}
                      size="sm"
                    />
                    <Link
                      href={`/books/${q.book.id}`}
                      className="min-w-0 flex-1 truncate text-sm text-stone-800 hover:underline"
                    >
                      {q.book.title}
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </Card>

          {t.recentlyFinished.length ? (
            <Card>
              <CardTitle>Recently finished</CardTitle>
              <ul className="space-y-2">
                {t.recentlyFinished.map((f) => (
                  <li key={f.readId} className="text-sm">
                    <Link href={`/books/${f.bookId}`} className="text-stone-800 hover:underline">
                      {f.title}
                    </Link>
                    <span className="block text-xs text-stone-500">
                      {relativeDay(f.finishedOn, t.today)}{' '}
                      <span className="text-amber-500">{stars(f.rating)}</span>
                    </span>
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
