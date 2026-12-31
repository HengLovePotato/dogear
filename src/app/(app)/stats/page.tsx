import type { Metadata } from 'next';
import Link from 'next/link';
import { BarChart } from '@/components/bar-chart';
import { Card, CardTitle, PageHeader, Stat, cx } from '@/components/ui';
import { yearOf } from '@/domain/dates';
import {
  FORMAT_LABELS,
  MONTH_NAMES,
  formatDate,
  formatDuration,
  plural,
  stars,
} from '@/lib/format';
import { YearParam } from '@/lib/schemas';
import { requireUser } from '@/server/auth/current-user';
import { getStats } from '@/server/services/insights.service';
import { todayFor } from '@/server/services/reads.service';

export const metadata: Metadata = { title: 'Stats' };

export default async function StatsPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string }>;
}) {
  const user = await requireUser();
  const current = yearOf(todayFor(user));
  const parsed = YearParam.safeParse((await searchParams).year ?? current);
  const year = parsed.success ? parsed.data : current;
  const s = await getStats(user, year);
  const maxGenre = Math.max(1, ...s.genres.map((g) => g.books));
  const hasAudio = s.months.some((m) => m.audioMinutes > 0);

  return (
    <>
      <PageHeader
        title={`${year} in reading`}
        description={
          s.books
            ? `${plural(s.books, 'book')} finished${s.bestMonth ? `; ${MONTH_NAMES[s.bestMonth - 1]} was your best month` : ''}.`
            : 'Nothing finished this year yet.'
        }
        actions={
          <nav aria-label="Year" className="flex flex-wrap gap-1">
            {s.years.map((y) => (
              <Link
                key={y}
                href={`/stats?year=${y}`}
                aria-current={y === year ? 'page' : undefined}
                className={cx(
                  'rounded-full px-3 py-1.5 text-sm font-medium',
                  y === year
                    ? 'bg-ribbon-700 text-white'
                    : 'bg-white text-stone-700 ring-1 ring-stone-200',
                )}
              >
                {y}
              </Link>
            ))}
          </nav>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          label="Books"
          value={s.books}
          hint={`${s.formats.PRINT} print · ${s.formats.EBOOK} e-book · ${s.formats.AUDIO} audio`}
        />
        <Stat
          label="Pages"
          value={s.pages.toLocaleString('en-GB')}
          hint={s.audioMinutes ? `+ ${formatDuration(s.audioMinutes)} listened` : undefined}
        />
        <Stat
          label="Reading days"
          value={s.readingDays}
          hint={`Longest streak ever: ${plural(s.streak.longest, 'day')}`}
        />
        <Stat
          label="Average rating"
          value={s.averageRating ?? '—'}
          hint={s.averageRating ? stars(Math.round(s.averageRating)) : 'No ratings yet'}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardTitle>Books finished per month</CardTitle>
          <BarChart
            label={`Books finished per month in ${year}`}
            table
            valueHeader="Books"
            bars={s.months.map((m) => ({
              key: String(m.month),
              label: MONTH_NAMES[m.month - 1]!.slice(0, 1),
              value: m.books,
              detail: `${MONTH_NAMES[m.month - 1]}: ${plural(m.books, 'book')}`,
            }))}
          />
        </Card>
        <Card>
          <CardTitle>Pages read per month</CardTitle>
          <BarChart
            label={`Pages read per month in ${year}`}
            table
            valueHeader="Pages"
            bars={s.months.map((m) => ({
              key: String(m.month),
              label: MONTH_NAMES[m.month - 1]!.slice(0, 1),
              value: m.pages,
              detail: `${MONTH_NAMES[m.month - 1]}: ${m.pages.toLocaleString('en-GB')} pages`,
            }))}
          />
        </Card>
        {hasAudio ? (
          <Card>
            <CardTitle>Listening per month</CardTitle>
            <BarChart
              label={`Minutes listened per month in ${year}`}
              color="bg-cover-ochre"
              table
              valueHeader="Minutes"
              bars={s.months.map((m) => ({
                key: String(m.month),
                label: MONTH_NAMES[m.month - 1]!.slice(0, 1),
                value: m.audioMinutes,
                detail: `${MONTH_NAMES[m.month - 1]}: ${formatDuration(m.audioMinutes)}`,
              }))}
            />
          </Card>
        ) : null}
        <Card>
          <CardTitle>Genres</CardTitle>
          {s.genres.length === 0 ? (
            <p className="text-sm text-stone-500">Finish a book to see your genres.</p>
          ) : (
            <ul className="space-y-2">
              {s.genres.slice(0, 8).map((g) => (
                <li
                  key={g.genre}
                  className="grid grid-cols-[9rem_1fr_2rem] items-center gap-3 text-sm"
                >
                  <span className="truncate text-stone-700">{g.genre}</span>
                  <span
                    className="bg-ribbon-500 h-2.5 rounded-r-[4px]"
                    style={{ width: `${(g.books / maxGenre) * 100}%` }}
                  />
                  <span className="tnum text-right text-stone-600">{g.books}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardTitle>Habits</CardTitle>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <dt className="text-stone-500">Typical time to finish</dt>
            <dd className="tnum text-stone-900">
              {s.medianDaysToFinish ? plural(Math.round(s.medianDaysToFinish), 'day') : '—'}
            </dd>
            <dt className="text-stone-500">Reading speed</dt>
            <dd className="tnum text-stone-900">
              {s.pagesPerHour ? `${s.pagesPerHour} pages an hour` : 'Log minutes to see it'}
            </dd>
            <dt className="text-stone-500">Longest book</dt>
            <dd className="text-stone-900">
              {s.longestBook
                ? `${s.longestBook.title} (${s.longestBook.length.toLocaleString('en-GB')} pages, ${FORMAT_LABELS[s.longestBook.format].toLowerCase()})`
                : '—'}
            </dd>
            <dt className="text-stone-500">Current streak</dt>
            <dd className="text-stone-900">{plural(s.streak.current, 'day')}</dd>
            {s.streak.longestEndedOn ? (
              <>
                <dt className="text-stone-500">Best streak ended</dt>
                <dd className="text-stone-900">{formatDate(s.streak.longestEndedOn)}</dd>
              </>
            ) : null}
          </dl>
        </Card>
        <Card>
          <CardTitle>Top rated</CardTitle>
          {s.topRated.length === 0 ? (
            <p className="text-sm text-stone-500">Rate books when you finish them.</p>
          ) : (
            <ol className="space-y-2 text-sm">
              {s.topRated.map((t) => (
                <li key={t.readId} className="flex justify-between gap-3">
                  <Link
                    href={`/books/${t.bookId}`}
                    className="truncate text-stone-800 hover:underline"
                  >
                    {t.title}
                  </Link>
                  <span className="shrink-0 text-amber-500" aria-label={`${t.rating} stars`}>
                    {stars(t.rating)}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>
    </>
  );
}
