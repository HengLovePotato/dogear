'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, errorMessage } from '@/lib/api-client';
import { clock, formatDate, formatDuration, formatUnits, type Unit } from '@/lib/format';
import { Alert } from './ui';

interface Session {
  id: string;
  date: string;
  startPosition: number;
  endPosition: number;
  units: number;
  minutes: number | null;
  note: string;
}

/** A read's sessions, newest first, with the units each one added in the replay. */
export function SessionList({ sessions, unit }: { sessions: Session[]; unit: Unit }) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? sessions : sessions.slice(0, 8);
  const pos = (n: number) => (unit === 'minutes' ? clock(n) : `p. ${n}`);

  async function remove(id: string) {
    setPending(id);
    setError(null);
    try {
      await api(`/reading-sessions/${id}`, { method: 'DELETE' });
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(null);
    }
  }

  if (sessions.length === 0) {
    return <p className="text-sm text-stone-500">No sessions logged for this read yet.</p>;
  }
  return (
    <div className="space-y-2">
      {error ? <Alert>{error}</Alert> : null}
      <ul className="divide-y divide-stone-100">
        {shown.map((s) => (
          <li key={s.id} className="flex items-start gap-3 py-2 text-sm">
            <span className="w-16 shrink-0 text-stone-500">{formatDate(s.date, false)}</span>
            <div className="min-w-0 flex-1">
              <p className="tnum text-stone-800">
                {pos(s.startPosition)} → {pos(s.endPosition)}{' '}
                <span className="text-stone-500">
                  ({s.units === 0 ? 're-read' : `+${formatUnits(s.units, unit)}`}
                  {s.minutes ? `, ${formatDuration(s.minutes)}` : ''})
                </span>
              </p>
              {s.note ? <p className="text-stone-600 italic">{s.note}</p> : null}
            </div>
            <button
              type="button"
              onClick={() => remove(s.id)}
              disabled={pending !== null}
              className="shrink-0 rounded px-1.5 text-xs text-stone-400 hover:bg-rose-50 hover:text-rose-700"
              aria-label={`Delete session on ${formatDate(s.date)}`}
            >
              {pending === s.id ? '…' : 'Delete'}
            </button>
          </li>
        ))}
      </ul>
      {sessions.length > 8 ? (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          className="text-ribbon-700 text-sm hover:underline"
        >
          {showAll ? 'Show fewer' : `Show all ${sessions.length} sessions`}
        </button>
      ) : null}
    </div>
  );
}
