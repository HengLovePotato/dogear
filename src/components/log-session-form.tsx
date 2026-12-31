'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { api, ApiError, errorMessage } from '@/lib/api-client';
import { formatUnits, parsePosition, type Unit } from '@/lib/format';
import { Alert, Button, Input, cx } from './ui';

interface Props {
  readId: string;
  title: string;
  unit: Unit;
  position: number;
  length: number;
  today: string;
  startedOn: string | null;
}

/**
 * Quick session logging: "I'm on page N" or "I read N pages", optionally with time spent, an
 * earlier date and a note. When the session reaches the last page it offers to finish the book.
 */
export function LogSessionForm({ readId, title, unit, position, length, today, startedOn }: Props) {
  const router = useRouter();
  const [mode, setMode] = useState<'position' | 'amount'>('position');
  const [value, setValue] = useState('');
  const [minutes, setMinutes] = useState('');
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');
  const [more, setMore] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [reachedEnd, setReachedEnd] = useState(false);

  const noun = unit === 'minutes' ? 'minute' : 'page';
  const id = (s: string) => `${s}-${readId}`;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setDone(null);
    const n = parsePosition(value, unit);
    if (n === null) {
      setError(
        unit === 'minutes' ? 'Enter minutes, or hours:minutes like 3:25' : 'Enter a whole number',
      );
      return;
    }
    const mins = minutes.trim() === '' ? null : Number(minutes);
    if (mins !== null && (!Number.isInteger(mins) || mins < 1 || mins > 1440)) {
      setError('Time spent should be between 1 and 1440 minutes');
      return;
    }
    setPending(true);
    try {
      const res = await api<{ session: { units: number }; reachedEnd: boolean }>(
        `/reads/${readId}/sessions`,
        {
          method: 'POST',
          body: {
            ...(mode === 'position' ? { endPosition: n } : { amount: n }),
            date: date || today,
            minutes: mins,
            note,
          },
        },
      );
      setDone(`Logged ${formatUnits(res.session.units, unit)}`);
      setReachedEnd(res.reachedEnd);
      setValue('');
      setMinutes('');
      setNote('');
      setDate(today);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? (err.fieldErrors.endPosition?.[0] ?? err.message)
          : errorMessage(err),
      );
    } finally {
      setPending(false);
    }
  }

  async function finish() {
    setPending(true);
    try {
      await api(`/reads/${readId}/transitions`, { method: 'POST', body: { action: 'finish' } });
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  if (reachedEnd) {
    return (
      <div className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900 ring-1 ring-emerald-200">
        <p className="font-medium">You reached the end of {title}. 🎉</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button onClick={finish} disabled={pending}>
            Mark as finished
          </Button>
          <Button variant="ghost" onClick={() => setReachedEnd(false)}>
            Not yet
          </Button>
        </div>
        {error ? <p className="mt-2 text-rose-700">{error}</p> : null}
      </div>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      className="space-y-2"
      noValidate
      aria-label={`Log reading for ${title}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <div
          className="inline-flex rounded-lg bg-stone-100 p-0.5 text-xs font-medium"
          role="group"
          aria-label="How to log"
        >
          {(['position', 'amount'] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => setMode(m)}
              className={cx(
                'rounded-md px-2 py-1',
                mode === m ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500',
              )}
            >
              {m === 'position' ? `I’m on ${noun}` : `I read`}
            </button>
          ))}
        </div>
        <label htmlFor={id('value')} className="sr-only">
          {mode === 'position' ? `Current ${noun}` : `${noun}s read`}
        </label>
        <div className="w-28">
          <Input
            id={id('value')}
            inputMode={unit === 'minutes' ? 'text' : 'numeric'}
            placeholder={
              mode === 'position'
                ? unit === 'minutes'
                  ? `e.g. ${Math.floor(Math.min(length, position + 30) / 60)}:${String(Math.min(length, position + 30) % 60).padStart(2, '0')}`
                  : String(Math.min(length, position + 20))
                : unit === 'minutes'
                  ? 'minutes'
                  : 'pages'
            }
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </div>
        <Button type="submit" disabled={pending}>
          {pending ? 'Saving…' : 'Log'}
        </Button>
        <button
          type="button"
          className="text-xs text-stone-500 underline-offset-2 hover:underline"
          aria-expanded={more}
          onClick={() => setMore((v) => !v)}
        >
          {more ? 'Fewer options' : 'Time, date, note'}
        </button>
      </div>
      {more ? (
        <div className="grid gap-2 sm:grid-cols-[8rem_10rem_1fr]">
          <div>
            <label htmlFor={id('minutes')} className="text-xs text-stone-500">
              Minutes spent
            </label>
            <Input
              id={id('minutes')}
              inputMode="numeric"
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor={id('date')} className="text-xs text-stone-500">
              Day
            </label>
            <Input
              id={id('date')}
              type="date"
              value={date}
              max={today}
              min={startedOn ?? undefined}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor={id('note')} className="text-xs text-stone-500">
              Note
            </label>
            <Input
              id={id('note')}
              value={note}
              maxLength={500}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </div>
      ) : null}
      {error ? <Alert>{error}</Alert> : null}
      {done ? (
        <p role="status" className="text-sm text-emerald-700">
          {done}
        </p>
      ) : null}
    </form>
  );
}
