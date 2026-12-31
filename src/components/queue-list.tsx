'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, errorMessage } from '@/lib/api-client';
import { formatUnits, type Unit } from '@/lib/format';
import { BookCover } from './book-cover';
import { Alert, Button } from './ui';

interface QueueItem {
  id: string;
  book: {
    id: string;
    title: string;
    author: string;
    coverColor: string;
    length: number;
    unit: Unit;
  };
}

/** The up-next queue with move up / move down; saves the whole order in one request. */
export function QueueList({ items: initial }: { items: QueueItem[] }) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function move(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    [next[index], next[target]] = [next[target]!, next[index]!];
    const previous = items;
    setItems(next);
    setPending(true);
    setError(null);
    try {
      await api('/queue', { method: 'PUT', body: { readIds: next.map((i) => i.id) } });
      router.refresh();
    } catch (err) {
      setItems(previous);
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  async function start(readId: string) {
    setPending(true);
    try {
      await api(`/reads/${readId}/transitions`, { method: 'POST', body: { action: 'start' } });
      router.push('/today');
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
      setPending(false);
    }
  }

  return (
    <div className="space-y-3">
      {error ? <Alert>{error}</Alert> : null}
      <ol className="divide-y divide-stone-200 rounded-2xl border border-stone-200 bg-white">
        {items.map((item, i) => (
          <li key={item.id} className="flex items-center gap-3 px-4 py-3">
            <span className="tnum w-5 text-right text-sm text-stone-400">{i + 1}</span>
            <BookCover
              title={item.book.title}
              author={item.book.author}
              color={item.book.coverColor}
              size="sm"
            />
            <div className="min-w-0 flex-1">
              <Link
                href={`/books/${item.book.id}`}
                className="block truncate font-medium text-stone-900 hover:underline"
              >
                {item.book.title}
              </Link>
              <p className="truncate text-sm text-stone-500">
                {item.book.author} · {formatUnits(item.book.length, item.book.unit)}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button
                variant="ghost"
                aria-label={`Move ${item.book.title} up`}
                disabled={pending || i === 0}
                onClick={() => move(i, -1)}
              >
                ↑
              </Button>
              <Button
                variant="ghost"
                aria-label={`Move ${item.book.title} down`}
                disabled={pending || i === items.length - 1}
                onClick={() => move(i, 1)}
              >
                ↓
              </Button>
              <Button
                variant="secondary"
                disabled={pending}
                onClick={() => start(item.id)}
                className="hidden sm:inline-flex"
              >
                Start
              </Button>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
