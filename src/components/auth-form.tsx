'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { api, ApiError, errorMessage } from '@/lib/api-client';
import { Alert, Button, Field, Input } from './ui';

type Mode = 'login' | 'register';

/** The browser's IANA time zone, so "today" matches the reader's clock from the first session. */
function detectTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
}

export function AuthForm({ mode, next }: { mode: Mode; next?: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[] | undefined>>({});

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    setFieldErrors({});
    try {
      const body =
        mode === 'register'
          ? {
              name: String(form.get('name') ?? ''),
              email: String(form.get('email') ?? ''),
              password: String(form.get('password') ?? ''),
              timezone: detectTimeZone(),
            }
          : {
              email: String(form.get('email') ?? ''),
              password: String(form.get('password') ?? ''),
            };
      await api(`/auth/${mode}`, { method: 'POST', body });
      router.replace(next ?? '/today');
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
      if (err instanceof ApiError) setFieldErrors(err.fieldErrors);
      setPending(false);
    }
  }

  const fe = (name: string) => fieldErrors[name]?.[0];

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error ? <Alert>{error}</Alert> : null}
      {mode === 'register' ? (
        <Field label="Name" htmlFor="name" error={fe('name')}>
          <Input id="name" name="name" autoComplete="name" required maxLength={80} />
        </Field>
      ) : null}
      <Field label="Email" htmlFor="email" error={fe('email')}>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      <Field
        label="Password"
        htmlFor="password"
        error={fe('password')}
        hint={mode === 'register' ? 'At least 10 characters.' : undefined}
      >
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
          required
          minLength={mode === 'register' ? 10 : undefined}
        />
      </Field>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? 'Please wait…' : mode === 'register' ? 'Create account' : 'Sign in'}
      </Button>
      <p className="text-center text-sm text-stone-600">
        {mode === 'register' ? (
          <>
            Already have an account?{' '}
            <Link className="text-ribbon-700 font-medium hover:underline" href="/login">
              Sign in
            </Link>
          </>
        ) : (
          <>
            New here?{' '}
            <Link className="text-ribbon-700 font-medium hover:underline" href="/register">
              Create an account
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
