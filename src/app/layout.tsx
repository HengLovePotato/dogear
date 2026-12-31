import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Dogear — know where you are in every book', template: '%s · Dogear' },
  description:
    'A reading tracker that knows where you are in every book: finish-date forecasts, a yearly goal that tells you if you are on pace, reading streaks, shelves and notes.',
};

export const viewport: Viewport = { themeColor: '#82243c' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
