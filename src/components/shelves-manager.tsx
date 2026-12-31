'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { api, errorMessage } from '@/lib/api-client';
import { plural } from '@/lib/format';
import { Alert, Button, EmptyState, Input } from './ui';

interface Shelf {
  id: string;
  name: string;
  bookCount: number;
}

/** Create, rename and delete shelves. Deleting a shelf never deletes its books. */
export function ShelvesManager({ shelves }: { shelves: Shelf[] }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);

  async function run(fn: () => Promise<unknown>) {
    setPending(true);
    setError(null);
    try {
      await fn();
      setEditing(null);
      setConfirming(null);
      router.refresh();
      return true;
    } catch (err) {
      setError(errorMessage(err));
      return false;
    } finally {
      setPending(false);
    }
  }

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const name = String(new FormData(form).get('name') ?? '');
    if (await run(() => api('/shelves', { method: 'POST', body: { name } }))) form.reset();
  }

  function rename(e: FormEvent<HTMLFormElement>, id: string) {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get('name') ?? '');
    void run(() => api(`/shelves/${id}`, { method: 'PATCH', body: { name } }));
  }

  return (
    <div className="space-y-4">
      <form onSubmit={create} className="flex gap-2" aria-label="New shelf">
        <label htmlFor="new-shelf" className="sr-only">
          New shelf name
        </label>
        <Input
          id="new-shelf"
          name="name"
          placeholder="New shelf, e.g. Book club"
          maxLength={40}
          required
        />
        <Button type="submit" disabled={pending} className="shrink-0">
          Add shelf
        </Button>
      </form>
      {error ? <Alert>{error}</Alert> : null}
      {shelves.length === 0 ? (
        <EmptyState title="No shelves yet">
          Shelves group books any way you like: a book club, a theme, a year.
        </EmptyState>
      ) : (
        <ul className="divide-y divide-stone-200 rounded-2xl border border-stone-200 bg-white">
          {shelves.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              {editing === s.id ? (
                <form onSubmit={(e) => rename(e, s.id)} className="flex flex-1 gap-2">
                  <label htmlFor={`rename-${s.id}`} className="sr-only">
                    Shelf name
                  </label>
                  <Input
                    id={`rename-${s.id}`}
                    name="name"
                    defaultValue={s.name}
                    maxLength={40}
                    autoFocus
                  />
                  <Button type="submit" disabled={pending}>
                    Save
                  </Button>
                  <Button variant="ghost" onClick={() => setEditing(null)}>
                    Cancel
                  </Button>
                </form>
              ) : (
                <>
                  <Link
                    href={`/library?shelf=${s.id}`}
                    className="min-w-0 flex-1 truncate font-medium text-stone-900 hover:underline"
                  >
                    {s.name}
                  </Link>
                  <span className="text-sm text-stone-500">{plural(s.bookCount, 'book')}</span>
                  <Button variant="ghost" onClick={() => setEditing(s.id)}>
                    Rename
                  </Button>
                  {confirming === s.id ? (
                    <Button
                      variant="danger"
                      disabled={pending}
                      onClick={() => run(() => api(`/shelves/${s.id}`, { method: 'DELETE' }))}
                    >
                      Delete shelf (books stay)
                    </Button>
                  ) : (
                    <Button
                      variant="ghost"
                      className="text-stone-500"
                      onClick={() => setConfirming(s.id)}
                    >
                      Delete
                    </Button>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
