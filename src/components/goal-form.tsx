'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { api, ApiError, errorMessage } from '@/lib/api-client';
import { Alert, Button, Field, Input } from './ui';

export function GoalForm({
  year,
  initial,
}: {
  year: number;
  initial: { targetBooks: number; targetPages: number | null } | null;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[] | undefined>>({});

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const pages = String(f.get('targetPages') ?? '').trim();
    setPending(true);
    setError(null);
    setFieldErrors({});
    try {
      await api(`/goals/${year}`, {
        method: 'PUT',
        body: {
          targetBooks: Number(f.get('targetBooks')),
          targetPages: pages ? Number(pages) : null,
        },
      });
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
      if (err instanceof ApiError) setFieldErrors(err.fieldErrors);
    } finally {
      setPending(false);
    }
  }

  async function remove() {
    setPending(true);
    try {
      await api(`/goals/${year}`, { method: 'DELETE' });
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3" noValidate>
      {error ? <Alert>{error}</Alert> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Books" htmlFor="targetBooks" error={fieldErrors.targetBooks?.[0]}>
          <Input
            id="targetBooks"
            name="targetBooks"
            type="number"
            min={1}
            max={500}
            required
            defaultValue={initial?.targetBooks ?? 24}
          />
        </Field>
        <Field label="Pages (optional)" htmlFor="targetPages" error={fieldErrors.targetPages?.[0]}>
          <Input
            id="targetPages"
            name="targetPages"
            type="number"
            min={1}
            defaultValue={initial?.targetPages ?? ''}
          />
        </Field>
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {initial ? 'Update goal' : `Set ${year} goal`}
        </Button>
        {initial ? (
          <Button variant="ghost" onClick={remove} disabled={pending}>
            Remove goal
          </Button>
        ) : null}
      </div>
    </form>
  );
}
