import type { Metadata } from 'next';
import { ShelvesManager } from '@/components/shelves-manager';
import { PageHeader } from '@/components/ui';
import { requireUser } from '@/server/auth/current-user';
import { listShelves } from '@/server/services/books.service';

export const metadata: Metadata = { title: 'Shelves' };

export default async function ShelvesPage() {
  const user = await requireUser();
  const shelves = await listShelves(user);
  return (
    <>
      <PageHeader
        title="Shelves"
        description="Your own way of grouping books. A book can sit on several shelves."
      />
      <ShelvesManager shelves={shelves} />
    </>
  );
}
