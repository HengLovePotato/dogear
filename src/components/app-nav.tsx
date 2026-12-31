'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api-client';
import { Logo } from './logo';
import { cx } from './ui';

export const NAV_LINKS = [
  { href: '/today', label: 'Today', mobile: true },
  { href: '/library', label: 'Library', mobile: true },
  { href: '/goals', label: 'Goals', mobile: true },
  { href: '/stats', label: 'Stats', mobile: true },
  { href: '/shelves', label: 'Shelves', mobile: false },
] as const;

function isActive(pathname: string, href: string) {
  if (href === '/library' && pathname.startsWith('/books')) return true;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Top bar with the main sections; on phones the sections move to a bottom tab bar. */
export function AppNav({ userName }: { userName: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function signOut() {
    setSigningOut(true);
    try {
      await api('/auth/logout', { method: 'POST' });
    } finally {
      router.replace('/login');
      router.refresh();
    }
  }

  return (
    <>
      <header className="bg-ribbon-900 sticky top-0 z-20 text-white shadow-sm">
        <div className="mx-auto flex max-w-5xl items-center gap-2 px-3 py-2.5 sm:gap-4 sm:px-6">
          <Link href="/today" className="flex shrink-0 items-center gap-2 font-serif text-lg">
            <Logo className="size-7" />
            <span>Dogear</span>
          </Link>
          <nav aria-label="Main" className="hidden items-center gap-1 sm:flex">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                aria-current={isActive(pathname, link.href) ? 'page' : undefined}
                className={cx(
                  'rounded-lg px-3 py-1.5 text-sm font-medium',
                  isActive(pathname, link.href)
                    ? 'bg-ribbon-700 text-white'
                    : 'text-ribbon-100 hover:bg-ribbon-700',
                )}
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="flex-1" />
          <Link
            href="/settings"
            aria-current={pathname === '/settings' ? 'page' : undefined}
            className={cx(
              'max-w-36 truncate rounded-lg px-2 py-1.5 text-sm',
              pathname === '/settings' ? 'bg-ribbon-700' : 'text-ribbon-100 hover:bg-ribbon-700',
            )}
          >
            {userName}
          </Link>
          <button
            type="button"
            onClick={signOut}
            disabled={signingOut}
            className="text-ribbon-100 hover:bg-ribbon-700 shrink-0 rounded-lg px-2 py-1.5 text-sm"
          >
            Sign out
          </button>
        </div>
      </header>
      <nav
        aria-label="Sections"
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-stone-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden"
      >
        {NAV_LINKS.filter((l) => l.mobile).map((link) => (
          <Link
            key={link.href}
            href={link.href}
            aria-current={isActive(pathname, link.href) ? 'page' : undefined}
            className={cx(
              'flex items-center justify-center py-3 text-sm font-medium',
              isActive(pathname, link.href) ? 'text-ribbon-700' : 'text-stone-500',
            )}
          >
            {link.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
