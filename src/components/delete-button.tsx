'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, errorMessage } from '@/lib/api-client';
import { Button } from './ui';

/** A two-step delete: the first click asks, the second deletes. No browser dialogs. */
export function DeleteButton({
  path,
  label,
  confirmLabel,
  redirectTo,
}: {
  path: string;
  label: string;
  confirmLabel: string;
  redirectTo?: string;
}) {
  const router = useRouter();
  const [armed, setArmed] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setPending(true);
    try {
      await api(path, { method: 'DELETE' });
      if (redirectTo) router.push(redirectTo);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
      setPending(false);
    }
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {armed ? (
        <>
          <Button variant="danger" onClick={run} disabled={pending}>
            {confirmLabel}
          </Button>
          <Button variant="ghost" onClick={() => setArmed(false)} disabled={pending}>
            Keep it
          </Button>
        </>
      ) : (
        <Button variant="ghost" onClick={() => setArmed(true)} className="text-stone-500">
          {label}
        </Button>
      )}
      {error ? <span className="text-sm text-rose-700">{error}</span> : null}
    </span>
  );
}
