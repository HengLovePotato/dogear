'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { api, ApiError, errorMessage } from '@/lib/api-client';
import { Alert, Button, Field, Input, Select } from './ui';

function timeZones(current: string): string[] {
  try {
    const zones = Intl.supportedValuesOf('timeZone');
    return zones.includes(current) ? zones : [current, ...zones];
  } catch {
    return [current];
  }
}

export function SettingsForm({ name, timezone }: { name: string; timezone: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[] | undefined>>({});

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setPending(true);
    setMessage(null);
    setError(null);
    setFieldErrors({});
    try {
      await api('/me', {
        method: 'PATCH',
        body: { name: String(f.get('name') ?? ''), timezone: String(f.get('timezone') ?? '') },
      });
      setMessage('Saved.');
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
      if (err instanceof ApiError) setFieldErrors(err.fieldErrors);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="max-w-md space-y-4" noValidate>
      {error ? <Alert>{error}</Alert> : null}
      {message ? <Alert tone="success">{message}</Alert> : null}
      <Field label="Name" htmlFor="name" error={fieldErrors.name?.[0]}>
        <Input id="name" name="name" defaultValue={name} maxLength={80} required />
      </Field>
      <Field
        label="Time zone"
        htmlFor="timezone"
        error={fieldErrors.timezone?.[0]}
        hint="“Today”, streaks and your yearly goal are counted in this time zone."
      >
        <Select id="timezone" name="timezone" defaultValue={timezone}>
          {timeZones(timezone).map((z) => (
            <option key={z} value={z}>
              {z.replaceAll('_', ' ')}
            </option>
          ))}
        </Select>
      </Field>
      <Button type="submit" disabled={pending}>
        Save settings
      </Button>
    </form>
  );
}
