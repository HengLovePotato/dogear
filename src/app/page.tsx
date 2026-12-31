import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BookCover } from '@/components/book-cover';
import { Logo } from '@/components/logo';
import { ButtonLink } from '@/components/ui';
import { getCurrentUser } from '@/server/auth/current-user';

const FEATURES = [
  {
    title: 'Progress that adds up',
    body: 'Log “I’m on page 212” or “I read 30 pages”. Sessions are replayed in order, so re-reading a chapter or backfilling last Tuesday never counts a page twice.',
  },
  {
    title: 'A finish date you can trust',
    body: 'Your last two weeks of reading — rest days included — become a forecast. Set a finish-by date and Dogear tells you how much a day it takes.',
  },
  {
    title: 'A goal that knows the calendar',
    body: 'Set a yearly target and see at a glance whether you are ahead, on pace or behind, and how many books a week would close the gap.',
  },
  {
    title: 'The whole reading life',
    body: 'Queue up next reads, pause, give up guilt-free, read again, shelve, rate, keep quotes and notes by page, and look back on your year.',
  },
];

export default async function Home() {
  if (await getCurrentUser()) redirect('/today');
  return (
    <div className="min-h-dvh">
      <header className="bg-ribbon-900 text-white">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3 sm:px-6">
          <Logo className="size-8" />
          <span className="font-serif text-xl">Dogear</span>
          <div className="flex-1" />
          <Link
            href="/login"
            className="text-ribbon-100 rounded-lg px-3 py-1.5 text-sm hover:bg-white/10"
          >
            Sign in
          </Link>
        </div>
        <div className="mx-auto grid max-w-5xl items-center gap-10 px-4 pt-10 pb-16 sm:px-6 md:grid-cols-[1.3fr_1fr]">
          <div>
            <h1 className="font-serif text-4xl leading-tight sm:text-5xl">
              Know where you are in every book.
            </h1>
            <p className="text-ribbon-100 mt-4 max-w-xl text-lg">
              Dogear is a reading tracker for people who read several books at once: it remembers
              your page, forecasts when you’ll finish, keeps your yearly goal honest and counts your
              streak.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/register" className="text-ribbon-900 bg-white hover:bg-stone-100">
                Start your reading log
              </ButtonLink>
              <ButtonLink
                href="/login"
                variant="ghost"
                className="text-white ring-1 ring-white/40 hover:bg-white/10"
              >
                Try the demo
              </ButtonLink>
            </div>
          </div>
          <div className="flex items-end justify-center gap-3" aria-hidden="true">
            <BookCover title="Middlemarch" author="George Eliot" color="FOREST" size="lg" />
            <BookCover
              title="Piranesi"
              author="Susanna Clarke"
              color="NAVY"
              size="lg"
              className="-mb-4"
            />
            <BookCover title="Circe" author="Madeline Miller" color="CLARET" size="lg" />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-14 sm:px-6">
        <div className="grid gap-6 sm:grid-cols-2">
          {FEATURES.map((f) => (
            <section key={f.title} className="rounded-2xl border border-stone-200 bg-white p-6">
              <h2 className="font-serif text-xl text-stone-900">{f.title}</h2>
              <p className="mt-2 text-stone-600">{f.body}</p>
            </section>
          ))}
        </div>
        <p className="mt-12 text-center text-sm text-stone-500">
          Open source under the MIT licence. Demo account:{' '}
          <span className="font-mono">demo@dogear.app</span> /{' '}
          <span className="font-mono">dogear-demo</span>
        </p>
      </main>
    </div>
  );
}
