'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, errorMessage } from '@/lib/api-client';
import { cx } from './ui';

/** Toggle chips for the shelves a book is on; each click saves the new set. */
export function ShelfPicker({
  bookId,
  shelves,
  selected: initial,
}: {
  bookId: string;
  shelves: Array<{ id: string; name: string }>;
  selected: string[];
}) {
  const router = useRouter();
  const [selected, setSelected] = useState(new Set(initial));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle(id: string) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    const previous = selected;
    setSelected(next);
    setPending(true);
    setError(null);
    try {
      await api(`/books/${bookId}/shelves`, { method: 'PUT', body: { shelfIds: [...next] } });
      router.refresh();
    } catch (err) {
      setSelected(previous);
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  if (shelves.length === 0) {
    return (
      <p className="text-sm text-stone-500">
        No shelves yet.{' '}
        <Link href="/shelves" className="text-ribbon-700 underline">
          Create one
        </Link>
        .
      </p>
    );
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Shelves">
        {shelves.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={selected.has(s.id)}
            disabled={pending}
            onClick={() => toggle(s.id)}
            className={cx(
              'rounded-full px-3 py-1 text-sm ring-1',
              selected.has(s.id)
                ? 'bg-ribbon-600 ring-ribbon-600 text-white'
                : 'bg-white text-stone-700 ring-stone-300 hover:bg-stone-50',
            )}
          >
            {s.name}
          </button>
        ))}
      </div>
      {error ? <p className="text-sm text-rose-700">{error}</p> : null}
    </div>
  );
}
