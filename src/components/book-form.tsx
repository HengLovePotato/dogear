'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { api, ApiError, errorMessage } from '@/lib/api-client';
import { COVER_COLORS } from '@/lib/schemas';
import { BookCover, COVER_SWATCH } from './book-cover';
import { RatingInput } from './rating-input';
import { Alert, Button, Field, Input, Select, cx } from './ui';

type Format = 'PRINT' | 'EBOOK' | 'AUDIO';
type Status = 'WANT_TO_READ' | 'READING' | 'FINISHED' | 'NONE';

export interface BookFormValues {
  title: string;
  author: string;
  format: Format;
  length: number | '';
  genre: string;
  publishedYear: number | '';
  isbn: string;
  coverColor: (typeof COVER_COLORS)[number];
}

const EMPTY: BookFormValues = {
  title: '',
  author: '',
  format: 'PRINT',
  length: '',
  genre: '',
  publishedYear: '',
  isbn: '',
  coverColor: 'NAVY',
};

const STATUS_OPTIONS: Array<{ value: Status; label: string; hint: string }> = [
  { value: 'WANT_TO_READ', label: 'Up next', hint: 'Add it to the end of your queue' },
  { value: 'READING', label: 'Reading now', hint: 'Start it today (or on a day you pick)' },
  { value: 'FINISHED', label: 'Already read', hint: 'Record a read from before' },
  { value: 'NONE', label: 'Just add it', hint: 'Keep it in the library only' },
];

/** Create or edit a book. On create it also decides what happens next (queue, start, finished). */
export function BookForm({
  mode,
  bookId,
  initial,
  shelves = [],
  today,
}: {
  mode: 'create' | 'edit';
  bookId?: string;
  initial?: BookFormValues;
  shelves?: Array<{ id: string; name: string }>;
  today: string;
}) {
  const router = useRouter();
  const [v, setV] = useState<BookFormValues>(initial ?? EMPTY);
  const [status, setStatus] = useState<Status>('WANT_TO_READ');
  const [rating, setRating] = useState<number | null>(null);
  const [shelfIds, setShelfIds] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[] | undefined>>({});

  const set = <K extends keyof BookFormValues>(key: K, value: BookFormValues[K]) =>
    setV((prev) => ({ ...prev, [key]: value }));
  const fe = (name: string) => fieldErrors[name]?.[0];
  const unitLabel = v.format === 'AUDIO' ? 'Length (minutes)' : 'Pages';

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    setFieldErrors({});
    const fields = {
      title: v.title,
      author: v.author,
      format: v.format,
      length: v.length === '' ? 0 : Number(v.length),
      genre: v.genre,
      publishedYear: v.publishedYear === '' ? null : Number(v.publishedYear),
      isbn: v.isbn,
      coverColor: v.coverColor,
    };
    try {
      if (mode === 'create') {
        const started = String(f.get('startedOn') ?? '');
        const finished = String(f.get('finishedOn') ?? '');
        const res = await api<{ book: { id: string } }>('/books', {
          method: 'POST',
          body: {
            ...fields,
            status,
            ...(status === 'READING' || status === 'FINISHED'
              ? { startedOn: started || undefined }
              : {}),
            ...(status === 'FINISHED'
              ? { finishedOn: finished || undefined, rating: rating ?? undefined }
              : {}),
            shelfIds,
          },
        });
        router.push(status === 'READING' ? '/today' : `/books/${res.book.id}`);
      } else {
        await api(`/books/${bookId}`, { method: 'PATCH', body: fields });
        router.push(`/books/${bookId}`);
      }
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
      if (err instanceof ApiError) setFieldErrors(err.fieldErrors);
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-6 lg:grid-cols-[1fr_14rem]" noValidate>
      <div className="space-y-5">
        {error ? <Alert>{error}</Alert> : null}
        <Field label="Title" htmlFor="title" error={fe('title')}>
          <Input
            id="title"
            required
            maxLength={300}
            value={v.title}
            onChange={(e) => set('title', e.target.value)}
          />
        </Field>
        <Field label="Author" htmlFor="author" error={fe('author')}>
          <Input
            id="author"
            maxLength={200}
            value={v.author}
            onChange={(e) => set('author', e.target.value)}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Format" htmlFor="format" error={fe('format')}>
            <Select
              id="format"
              value={v.format}
              onChange={(e) => set('format', e.target.value as Format)}
            >
              <option value="PRINT">Print</option>
              <option value="EBOOK">E-book</option>
              <option value="AUDIO">Audiobook</option>
            </Select>
          </Field>
          <Field
            label={unitLabel}
            htmlFor="length"
            error={fe('length')}
            hint={v.format === 'AUDIO' ? '9 h 40 min = 580' : undefined}
          >
            <Input
              id="length"
              type="number"
              inputMode="numeric"
              min={1}
              max={100000}
              required
              value={v.length}
              onChange={(e) => set('length', e.target.value === '' ? '' : Number(e.target.value))}
            />
          </Field>
          <Field label="Genre" htmlFor="genre" error={fe('genre')}>
            <Input
              id="genre"
              maxLength={60}
              value={v.genre}
              onChange={(e) => set('genre', e.target.value)}
            />
          </Field>
          <Field label="Year published" htmlFor="publishedYear" error={fe('publishedYear')}>
            <Input
              id="publishedYear"
              type="number"
              min={0}
              max={2100}
              value={v.publishedYear}
              onChange={(e) =>
                set('publishedYear', e.target.value === '' ? '' : Number(e.target.value))
              }
            />
          </Field>
          <Field
            label="ISBN (optional)"
            htmlFor="isbn"
            error={fe('isbn')}
            hint="10 or 13 digits; hyphens are fine"
          >
            <Input
              id="isbn"
              maxLength={32}
              value={v.isbn}
              onChange={(e) => set('isbn', e.target.value)}
            />
          </Field>
        </div>

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-stone-700">Cover colour</legend>
          <div className="flex flex-wrap gap-2">
            {COVER_COLORS.map((c) => (
              <label key={c} className="cursor-pointer">
                <input
                  type="radio"
                  name="coverColor"
                  value={c}
                  checked={v.coverColor === c}
                  onChange={() => set('coverColor', c)}
                  className="peer sr-only"
                />
                <span
                  className={cx(
                    'peer-focus-visible:outline-ribbon-600 block size-8 rounded-full ring-2 ring-offset-2 peer-focus-visible:outline-2',
                    COVER_SWATCH[c],
                    v.coverColor === c ? 'ring-stone-900' : 'ring-transparent',
                  )}
                />
                <span className="sr-only">{c.toLowerCase()}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {mode === 'create' ? (
          <>
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-stone-700">What now?</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {STATUS_OPTIONS.map((o) => (
                  <label
                    key={o.value}
                    className={cx(
                      'cursor-pointer rounded-xl p-3 ring-1',
                      status === o.value
                        ? 'bg-ribbon-50 ring-ribbon-500'
                        : 'bg-white ring-stone-200',
                    )}
                  >
                    <input
                      type="radio"
                      name="status"
                      value={o.value}
                      checked={status === o.value}
                      onChange={() => setStatus(o.value)}
                      className="sr-only"
                    />
                    <span className="block text-sm font-medium text-stone-900">{o.label}</span>
                    <span className="block text-xs text-stone-500">{o.hint}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            {status === 'READING' || status === 'FINISHED' ? (
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Started on" htmlFor="startedOn" error={fe('startedOn')}>
                  <Input
                    id="startedOn"
                    name="startedOn"
                    type="date"
                    max={today}
                    defaultValue={status === 'READING' ? today : ''}
                  />
                </Field>
                {status === 'FINISHED' ? (
                  <>
                    <Field label="Finished on" htmlFor="finishedOn" error={fe('finishedOn')}>
                      <Input id="finishedOn" name="finishedOn" type="date" max={today} required />
                    </Field>
                    <div className="space-y-1.5">
                      <span className="block text-sm font-medium text-stone-700">Rating</span>
                      <RatingInput value={rating} onChange={setRating} />
                    </div>
                  </>
                ) : null}
              </div>
            ) : null}
            {shelves.length ? (
              <fieldset>
                <legend className="mb-2 text-sm font-medium text-stone-700">Shelves</legend>
                <div className="flex flex-wrap gap-2">
                  {shelves.map((s) => {
                    const on = shelfIds.includes(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() =>
                          setShelfIds(on ? shelfIds.filter((x) => x !== s.id) : [...shelfIds, s.id])
                        }
                        className={cx(
                          'rounded-full px-3 py-1 text-sm ring-1',
                          on
                            ? 'bg-ribbon-600 ring-ribbon-600 text-white'
                            : 'bg-white text-stone-700 ring-stone-300',
                        )}
                      >
                        {s.name}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ) : null}
          </>
        ) : null}

        <div className="flex gap-2">
          <Button type="submit" disabled={pending}>
            {pending ? 'Saving…' : mode === 'create' ? 'Add book' : 'Save changes'}
          </Button>
          <Button variant="ghost" onClick={() => router.back()}>
            Cancel
          </Button>
        </div>
      </div>
      <div className="hidden lg:block">
        <p className="mb-2 text-sm font-medium text-stone-700">Preview</p>
        <BookCover
          title={v.title || 'Title'}
          author={v.author || 'Author'}
          color={v.coverColor}
          size="lg"
        />
      </div>
    </form>
  );
}
