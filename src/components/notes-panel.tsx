'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { api, ApiError, errorMessage } from '@/lib/api-client';
import { clock, type Unit } from '@/lib/format';
import { Alert, Button, Input, Select, Textarea } from './ui';

interface Note {
  id: string;
  kind: 'QUOTE' | 'NOTE';
  page: number | null;
  text: string;
}

/** Quotes and notes, ordered by page, with an add form. */
export function NotesPanel({
  bookId,
  notes,
  unit,
  length,
}: {
  bookId: string;
  notes: Note[];
  unit: Unit;
  length: number;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const page = String(f.get('page') ?? '').trim();
    setPending(true);
    setError(null);
    try {
      await api(`/books/${bookId}/notes`, {
        method: 'POST',
        body: {
          kind: f.get('kind'),
          page: page ? Number(page) : null,
          text: String(f.get('text') ?? ''),
        },
      });
      form.reset();
      router.refresh();
    } catch (err) {
      setError(
        err instanceof ApiError ? (err.fieldErrors.text?.[0] ?? err.message) : errorMessage(err),
      );
    } finally {
      setPending(false);
    }
  }

  async function remove(id: string) {
    setPending(true);
    try {
      await api(`/notes/${id}`, { method: 'DELETE' });
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-4">
      {notes.length === 0 ? (
        <p className="text-sm text-stone-500">No notes yet. Keep a quote or a thought for later.</p>
      ) : (
        <ul className="space-y-3">
          {notes.map((n) => (
            <li key={n.id} className="group flex gap-3">
              <span className="tnum w-14 shrink-0 pt-0.5 text-xs text-stone-400">
                {n.page ? (unit === 'minutes' ? clock(n.page) : `p. ${n.page}`) : ''}
              </span>
              <div className="min-w-0 flex-1">
                {n.kind === 'QUOTE' ? (
                  <blockquote className="border-ribbon-200 border-l-2 pl-3 font-serif text-stone-800 italic">
                    “{n.text}”
                  </blockquote>
                ) : (
                  <p className="text-sm text-stone-700">{n.text}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => remove(n.id)}
                disabled={pending}
                className="shrink-0 self-start rounded px-1.5 text-xs text-stone-400 hover:bg-rose-50 hover:text-rose-700"
                aria-label="Delete note"
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        onSubmit={add}
        className="space-y-2 rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200"
        aria-label="Add a note"
      >
        <div className="flex gap-2">
          <label htmlFor="note-kind" className="sr-only">
            Kind
          </label>
          <div className="w-28 shrink-0">
            <Select id="note-kind" name="kind" defaultValue="NOTE">
              <option value="NOTE">Note</option>
              <option value="QUOTE">Quote</option>
            </Select>
          </div>
          <label htmlFor="note-page" className="sr-only">
            {unit === 'minutes' ? 'Minute' : 'Page'}
          </label>
          <div className="w-28 shrink-0">
            <Input
              id="note-page"
              name="page"
              type="number"
              min={1}
              max={length}
              placeholder={unit === 'minutes' ? 'Minute' : 'Page'}
            />
          </div>
        </div>
        <label htmlFor="note-text" className="sr-only">
          Text
        </label>
        <Textarea
          id="note-text"
          name="text"
          required
          maxLength={2000}
          placeholder="What stayed with you?"
        />
        {error ? <Alert>{error}</Alert> : null}
        <Button type="submit" variant="secondary" disabled={pending}>
          Save note
        </Button>
      </form>
    </div>
  );
}
