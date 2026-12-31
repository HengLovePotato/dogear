import { AppNav } from '@/components/app-nav';
import { requireUser } from '@/server/auth/current-user';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <>
      <AppNav userName={user.name} />
      <main className="mx-auto max-w-5xl px-4 pt-6 pb-24 sm:px-6 sm:py-8">{children}</main>
    </>
  );
}
