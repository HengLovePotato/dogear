import type { Metadata } from 'next';
import Link from 'next/link';
import { BookCover } from '@/components/book-cover';
import { GoalChart } from '@/components/goal-chart';
import { GoalForm } from '@/components/goal-form';
import { GoalSummary } from '@/components/goal-summary';
import { Card, CardTitle, EmptyState, PageHeader, ProgressBar, Stat } from '@/components/ui';
import { yearOf } from '@/domain/dates';
import { formatDate, plural } from '@/lib/format';
import { YearParam } from '@/lib/schemas';
import { requireUser } from '@/server/auth/current-user';
import { getGoal } from '@/server/services/insights.service';
import { todayFor } from '@/server/services/reads.service';

export const metadata: Metadata = { title: 'Goals' };

export default async function GoalsPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string }>;
}) {
  const user = await requireUser();
  const current = yearOf(todayFor(user));
  const parsed = YearParam.safeParse((await searchParams).year ?? current);
  const year = parsed.success ? parsed.data : current;
  const g = await getGoal(user, year);

  return (
    <>
      <PageHeader
        title={`${year} reading goal`}
        actions={
          <nav aria-label="Year" className="flex gap-2 text-sm">
            <Link
              href={`/goals?year=${year - 1}`}
              className="rounded-lg bg-white px-3 py-2 ring-1 ring-stone-300 hover:bg-stone-50"
            >
              ← {year - 1}
            </Link>
            {year < current + 1 ? (
              <Link
                href={`/goals?year=${year + 1}`}
                className="rounded-lg bg-white px-3 py-2 ring-1 ring-stone-300 hover:bg-stone-50"
              >
                {year + 1} →
              </Link>
            ) : null}
          </nav>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          <Card>
            <CardTitle>Books finished, month by month</CardTitle>
            {g.goal ? (
              <GoalChart cumulative={g.cumulative} target={g.goal.targetBooks} />
            ) : (
              <p className="text-sm text-stone-600">
                Set a goal to compare your year against an even pace.
              </p>
            )}
          </Card>
          <Card>
            <CardTitle>Finished in {year}</CardTitle>
            {g.finished.length === 0 ? (
              <EmptyState title="No finished books yet">
                They’ll line up here as you finish them.
              </EmptyState>
            ) : (
              <ol className="grid grid-cols-3 gap-4 sm:grid-cols-5 md:grid-cols-6">
                {[...g.finished].reverse().map((f, i) => (
                  <li key={f.readId} className="space-y-1">
                    <Link href={`/books/${f.bookId}`} aria-label={`${i + 1}. ${f.title}`}>
                      <BookCover title={f.title} author={f.author} color={f.coverColor} />
                    </Link>
                    <p className="text-xs text-stone-500">
                      #{i + 1} · {formatDate(f.finishedOn, false)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
        <aside className="space-y-6">
          {g.pace ? (
            <Card>
              <CardTitle>Where you stand</CardTitle>
              <GoalSummary pace={g.pace} />
              <div className="mt-4 grid grid-cols-2 gap-2">
                <Stat label="Expected by now" value={g.pace.expected.toLocaleString('en-GB')} />
                <Stat label="On course for" value={g.pace.projected ?? '—'} />
              </div>
            </Card>
          ) : (
            <Card>
              <CardTitle>Where you stand</CardTitle>
              <p className="text-sm text-stone-600">
                {plural(g.finishedCount, 'book')} finished in {year}.
              </p>
            </Card>
          )}
          {g.pagesPace && g.goal?.targetPages ? (
            <Card>
              <CardTitle>Pages</CardTitle>
              <p className="tnum text-2xl font-semibold">
                {g.pagesRead.toLocaleString('en-GB')}
                <span className="text-base font-normal text-stone-500">
                  {' '}
                  / {g.goal.targetPages.toLocaleString('en-GB')}
                </span>
              </p>
              <div className="mt-2">
                <ProgressBar
                  value={(g.pagesRead / g.goal.targetPages) * 100}
                  label="Pages towards goal"
                />
              </div>
              <p className="mt-2 text-sm text-stone-600">
                {g.pagesPace.difference >= 0
                  ? `${Math.round(g.pagesPace.difference).toLocaleString('en-GB')} pages ahead of an even pace.`
                  : `${Math.round(-g.pagesPace.difference).toLocaleString('en-GB')} pages behind an even pace.`}
              </p>
            </Card>
          ) : null}
          <Card>
            <CardTitle>{g.goal ? 'Change the goal' : 'Set a goal'}</CardTitle>
            <GoalForm year={year} initial={g.goal} />
            <p className="mt-3 text-xs text-stone-500">
              Re-reads count when you finish them; books you didn’t finish don’t. Audiobooks count
              as books, not pages.
            </p>
          </Card>
        </aside>
      </div>
    </>
  );
}
