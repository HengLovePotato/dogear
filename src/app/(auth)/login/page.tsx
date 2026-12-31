import type { Metadata } from 'next';
import { AuthForm } from '@/components/auth-form';

export const metadata: Metadata = { title: 'Sign in' };

export default function LoginPage() {
  return (
    <>
      <h1 className="mb-1 text-xl font-semibold">Welcome back</h1>
      <p className="mb-5 text-sm text-stone-600">
        Demo: <span className="font-mono">demo@dogear.app</span> /{' '}
        <span className="font-mono">dogear-demo</span>
      </p>
      <AuthForm mode="login" />
    </>
  );
}
