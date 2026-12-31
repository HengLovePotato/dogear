import { ButtonLink } from '@/components/ui';

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-4 text-center">
      <p className="font-serif text-6xl text-stone-300">404</p>
      <h1 className="mt-2 text-xl font-semibold">This page isn’t on any shelf</h1>
      <p className="mt-1 text-stone-600">
        It may have been deleted, or it belongs to someone else.
      </p>
      <ButtonLink href="/today" className="mt-6">
        Back to today
      </ButtonLink>
    </main>
  );
}
