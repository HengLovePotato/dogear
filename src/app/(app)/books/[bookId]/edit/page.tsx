import type { Metadata } from 'next';
import { BookForm } from '@/components/book-form';
import { PageHeader } from '@/components/ui';
import { requireUser } from '@/server/auth/current-user';
import { idParam } from '@/server/http/route';
import { orNotFound } from '@/server/pages';
import { getBook } from '@/server/services/books.service';
import { todayFor } from '@/server/services/reads.service';

export const metadata: Metadata = { title: 'Edit book' };

export default async function EditBookPage({ params }: { params: Promise<{ bookId: string }> }) {
  const user = await requireUser();
  const { bookId } = await params;
  const { book } = await orNotFound((async () => getBook(user, idParam(bookId, 'Book')))());
  return (
    <>
      <PageHeader title="Edit book" eyebrow={book.title} />
      <BookForm
        mode="edit"
        bookId={book.id}
        today={todayFor(user)}
        initial={{
          title: book.title,
          author: book.author,
          format: book.format,
          length: book.length,
          genre: book.genre,
          publishedYear: book.publishedYear ?? '',
          isbn: book.isbn,
          coverColor: book.coverColor,
        }}
      />
    </>
  );
}
