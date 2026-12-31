import type { Metadata } from 'next';
import { AuthForm } from '@/components/auth-form';

export const metadata: Metadata = { title: 'Create an account' };

export default function RegisterPage() {
  return (
    <>
      <h1 className="mb-1 text-xl font-semibold">Start your reading log</h1>
      <p className="mb-5 text-sm text-stone-600">
        Your time zone is picked up from this device so “today” matches your clock.
      </p>
      <AuthForm mode="register" />
    </>
  );
}
