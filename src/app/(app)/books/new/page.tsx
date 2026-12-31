import type { Metadata } from 'next';
import { BookForm } from '@/components/book-form';
import { PageHeader } from '@/components/ui';
import { requireUser } from '@/server/auth/current-user';
import { listShelves } from '@/server/services/books.service';
import { todayFor } from '@/server/services/reads.service';

export const metadata: Metadata = { title: 'Add a book' };

export default async function NewBookPage() {
  const user = await requireUser();
  const shelves = await listShelves(user);
  return (
    <>
      <PageHeader title="Add a book" />
      <BookForm mode="create" shelves={shelves} today={todayFor(user)} />
    </>
  );
}
