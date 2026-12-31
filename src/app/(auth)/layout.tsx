import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Logo } from '@/components/logo';
import { getCurrentUser } from '@/server/auth/current-user';

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  if (await getCurrentUser()) redirect('/today');
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <Link href="/" className="mb-6 flex items-center gap-2 font-serif text-2xl text-stone-900">
        <span className="bg-ribbon-900 rounded-lg p-1">
          <Logo className="size-8" />
        </span>
        Dogear
      </Link>
      <div className="w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        {children}
      </div>
    </div>
  );
}
