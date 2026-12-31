'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { ReadAction, ReadStatus } from '@/domain/read-status';
import { api, errorMessage } from '@/lib/api-client';
import { RatingInput } from './rating-input';
import { Alert, Button, Field, Input, Textarea } from './ui';

interface Props {
  bookId: string;
  read: {
    id: string;
    status: ReadStatus;
    allowedActions: ReadAction[];
    startedOn: string | null;
    lastSessionOn: string | null;
    targetDate: string | null;
  } | null;
  /** Whether "read again" makes sense (the shown read is closed, or there is none). */
  canStartNew: boolean;
  today: string;
}

type Panel = 'finish' | 'abandon' | 'target' | null;

/** The buttons that move a read through its lifecycle, with small forms for finish and DNF. */
export function ReadActions({ bookId, read, canStartNew, today }: Props) {
  const router = useRouter();
  const [panel, setPanel] = useState<Panel>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rating, setRating] = useState<number | null>(null);
  const [logRemaining, setLogRemaining] = useState(true);

  const minClose = [read?.startedOn, read?.lastSessionOn].filter(Boolean).sort().pop() ?? undefined;

  async function run(fn: () => Promise<unknown>) {
    setPending(true);
    setError(null);
    try {
      await fn();
      setPanel(null);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  const transition = (body: object) =>
    run(() => api(`/reads/${read!.id}/transitions`, { method: 'POST', body }));

  function onFinish(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void transition({
      action: 'finish',
      date: String(f.get('date') || today),
      rating,
      review: String(f.get('review') ?? ''),
      logRemaining,
    });
  }

  function onAbandon(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void transition({
      action: 'abandon',
      date: String(f.get('date') || today),
      reason: String(f.get('reason') ?? ''),
    });
  }

  function onTarget(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const value = String(new FormData(e.currentTarget).get('target') ?? '');
    void run(() =>
      api(`/reads/${read!.id}`, { method: 'PATCH', body: { targetDate: value || null } }),
    );
  }

  const can = (a: ReadAction) => read?.allowedActions.includes(a) ?? false;
  const active = read?.status === 'READING' || read?.status === 'PAUSED';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {can('start') ? (
          <Button disabled={pending} onClick={() => transition({ action: 'start' })}>
            Start reading
          </Button>
        ) : null}
        {can('finish') ? (
          <Button disabled={pending} onClick={() => setPanel(panel === 'finish' ? null : 'finish')}>
            Finish
          </Button>
        ) : null}
        {can('pause') ? (
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() => transition({ action: 'pause' })}
          >
            Pause
          </Button>
        ) : null}
        {can('resume') ? (
          <Button disabled={pending} onClick={() => transition({ action: 'resume' })}>
            Resume
          </Button>
        ) : null}
        {active ? (
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() => setPanel(panel === 'target' ? null : 'target')}
          >
            {read?.targetDate ? 'Change finish-by date' : 'Set a finish-by date'}
          </Button>
        ) : null}
        {can('abandon') ? (
          <Button
            variant="ghost"
            disabled={pending}
            onClick={() => setPanel(panel === 'abandon' ? null : 'abandon')}
          >
            Did not finish
          </Button>
        ) : null}
        {canStartNew ? (
          <>
            <Button
              disabled={pending}
              onClick={() =>
                run(() =>
                  api(`/books/${bookId}/reads`, { method: 'POST', body: { status: 'READING' } }),
                )
              }
            >
              {read ? 'Read again' : 'Start reading'}
            </Button>
            <Button
              variant="secondary"
              disabled={pending}
              onClick={() =>
                run(() =>
                  api(`/books/${bookId}/reads`, {
                    method: 'POST',
                    body: { status: 'WANT_TO_READ' },
                  }),
                )
              }
            >
              Add to up next
            </Button>
          </>
        ) : null}
        {can('reopen') ? (
          <Button
            variant="ghost"
            disabled={pending}
            onClick={() => transition({ action: 'reopen' })}
          >
            {read?.status === 'ABANDONED' ? 'Pick it back up' : 'Reopen (undo finish)'}
          </Button>
        ) : null}
      </div>

      {panel === 'finish' ? (
        <form
          onSubmit={onFinish}
          className="space-y-3 rounded-xl bg-stone-50 p-4 ring-1 ring-stone-200"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Finished on" htmlFor="finish-date">
              <Input
                id="finish-date"
                name="date"
                type="date"
                defaultValue={today}
                max={today}
                min={minClose}
              />
            </Field>
            <div className="space-y-1.5">
              <span className="block text-sm font-medium text-stone-700">Rating</span>
              <RatingInput value={rating} onChange={setRating} />
            </div>
          </div>
          <Field label="Review (optional)" htmlFor="finish-review">
            <Textarea id="finish-review" name="review" maxLength={5000} />
          </Field>
          <label className="flex items-center gap-2 text-sm text-stone-700">
            <input
              type="checkbox"
              checked={logRemaining}
              onChange={(e) => setLogRemaining(e.target.checked)}
              className="accent-ribbon-600 size-4"
            />
            Count any pages I haven’t logged as read on that day
          </label>
          <div className="flex gap-2">
            <Button type="submit" disabled={pending}>
              Mark as finished
            </Button>
            <Button variant="ghost" onClick={() => setPanel(null)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : null}

      {panel === 'abandon' ? (
        <form
          onSubmit={onAbandon}
          className="space-y-3 rounded-xl bg-stone-50 p-4 ring-1 ring-stone-200"
        >
          <p className="text-sm text-stone-600">
            No guilt: it stays in your history where you stopped, and you can pick it back up later.
          </p>
          <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
            <Field label="Stopped on" htmlFor="dnf-date">
              <Input
                id="dnf-date"
                name="date"
                type="date"
                defaultValue={today}
                max={today}
                min={minClose}
              />
            </Field>
            <Field label="Why? (optional)" htmlFor="dnf-reason">
              <Input id="dnf-reason" name="reason" maxLength={500} />
            </Field>
          </div>
          <div className="flex gap-2">
            <Button type="submit" variant="danger" disabled={pending}>
              Mark as did not finish
            </Button>
            <Button variant="ghost" onClick={() => setPanel(null)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : null}

      {panel === 'target' ? (
        <form
          onSubmit={onTarget}
          className="flex flex-wrap items-end gap-2 rounded-xl bg-stone-50 p-4 ring-1 ring-stone-200"
        >
          <Field label="Finish by" htmlFor="target-date">
            <Input
              id="target-date"
              name="target"
              type="date"
              min={today}
              defaultValue={read?.targetDate ?? ''}
            />
          </Field>
          <Button type="submit" disabled={pending}>
            Save
          </Button>
          {read?.targetDate ? (
            <Button
              variant="ghost"
              disabled={pending}
              onClick={() =>
                run(() => api(`/reads/${read.id}`, { method: 'PATCH', body: { targetDate: null } }))
              }
            >
              Clear
            </Button>
          ) : null}
        </form>
      ) : null}

      {error ? <Alert>{error}</Alert> : null}
    </div>
  );
}
