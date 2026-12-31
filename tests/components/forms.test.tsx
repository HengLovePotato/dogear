import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BookForm } from '@/components/book-form';
import { QueueList } from '@/components/queue-list';
import { ShelvesManager } from '@/components/shelves-manager';
import { NotesPanel } from '@/components/notes-panel';
import { SessionList } from '@/components/session-list';
import { mockFetch } from './fetch-mock';
import { router } from './setup';

describe('BookForm', () => {
  it('adds a book that is being read now, with shelves, and goes to Today', async () => {
    const calls = mockFetch({ status: 201, body: { book: { id: 'b9' } } });
    render(
      <BookForm mode="create" today="2027-01-15" shelves={[{ id: 's1', name: 'Book club' }]} />,
    );
    await userEvent.type(screen.getByLabelText('Title'), 'Station Eleven');
    await userEvent.type(screen.getByLabelText('Author'), 'Emily St. John Mandel');
    await userEvent.type(screen.getByLabelText('Pages'), '333');
    await userEvent.click(screen.getByText('Reading now'));
    await userEvent.click(screen.getByRole('button', { name: 'Book club' }));
    await userEvent.click(screen.getByRole('button', { name: 'Add book' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]!.body).toMatchObject({
      title: 'Station Eleven',
      length: 333,
      format: 'PRINT',
      status: 'READING',
      startedOn: '2027-01-15',
      shelfIds: ['s1'],
    });
    expect(router.push).toHaveBeenCalledWith('/today');
  });

  it('records a finished read with a rating and labels audio lengths in minutes', async () => {
    const calls = mockFetch({ status: 201, body: { book: { id: 'b9' } } });
    render(<BookForm mode="create" today="2027-01-15" />);
    await userEvent.type(screen.getByLabelText('Title'), 'The Hobbit');
    await userEvent.selectOptions(screen.getByLabelText('Format'), 'AUDIO');
    await userEvent.type(screen.getByLabelText('Length (minutes)'), '662');
    await userEvent.click(screen.getByText('Already read'));
    await userEvent.type(screen.getByLabelText('Finished on'), '2026-09-09');
    await userEvent.click(screen.getByRole('radio', { name: '5 stars' }));
    await userEvent.click(screen.getByRole('button', { name: 'Add book' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]!.body).toMatchObject({
      format: 'AUDIO',
      status: 'FINISHED',
      finishedOn: '2026-09-09',
      rating: 5,
    });
    expect(router.push).toHaveBeenCalledWith('/books/b9');
  });

  it('shows field errors from the API', async () => {
    mockFetch({
      status: 422,
      body: {
        error: {
          code: 'VALIDATION_FAILED',
          message: 'Some fields are invalid',
          details: { fieldErrors: { isbn: ['That ISBN’s check digit doesn’t match'] } },
        },
      },
    });
    render(<BookForm mode="create" today="2027-01-15" />);
    await userEvent.type(screen.getByLabelText('Title'), 'X');
    await userEvent.click(screen.getByRole('button', { name: 'Add book' }));
    expect(await screen.findByText('That ISBN’s check digit doesn’t match')).toBeInTheDocument();
  });

  it('edits an existing book with PATCH', async () => {
    const calls = mockFetch({ body: {} });
    render(
      <BookForm
        mode="edit"
        bookId="b1"
        today="2027-01-15"
        initial={{
          title: 'Old',
          author: 'A',
          format: 'PRINT',
          length: 100,
          genre: '',
          publishedYear: '',
          isbn: '',
          coverColor: 'NAVY',
        }}
      />,
    );
    expect(screen.queryByText('What now?')).not.toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText('Title'));
    await userEvent.type(screen.getByLabelText('Title'), 'New');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(calls[0]).toMatchObject({
        url: '/api/v1/books/b1',
        method: 'PATCH',
        body: { title: 'New', length: 100 },
      }),
    );
  });
});

describe('QueueList', () => {
  const book = (id: string, title: string) => ({
    id,
    book: {
      id: `b-${id}`,
      title,
      author: 'Someone',
      coverColor: 'NAVY',
      length: 300,
      unit: 'pages' as const,
    },
  });

  it('moves a book up and saves the whole order', async () => {
    const calls = mockFetch({ body: { queue: [] } });
    render(<QueueList items={[book('a', 'Alpha'), book('b', 'Beta'), book('c', 'Gamma')]} />);
    expect(screen.getByRole('button', { name: 'Move Alpha up' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Move Gamma up' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toEqual({
      url: '/api/v1/queue',
      method: 'PUT',
      body: { readIds: ['a', 'c', 'b'] },
    });
    const items = screen.getAllByRole('listitem');
    expect(within(items[1]!).getByRole('link', { name: 'Gamma' })).toBeInTheDocument();
  });

  it('puts the order back if saving fails', async () => {
    mockFetch({
      status: 409,
      body: {
        error: { code: 'QUEUE_MISMATCH', message: 'Your queue changed. Reload and try again.' },
      },
    });
    render(<QueueList items={[book('a', 'Alpha'), book('b', 'Beta')]} />);
    await userEvent.click(screen.getByRole('button', { name: 'Move Beta up' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Your queue changed');
    expect(
      within(screen.getAllByRole('listitem')[0]!).getByRole('link', { name: 'Alpha' }),
    ).toBeInTheDocument();
  });
});

describe('ShelvesManager', () => {
  it('creates a shelf and asks before deleting one', async () => {
    const calls = mockFetch({ status: 201, body: { shelf: {} } }, { status: 204 });
    render(<ShelvesManager shelves={[{ id: 's1', name: 'Classics', bookCount: 3 }]} />);
    expect(screen.getByText('3 books')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('New shelf name'), 'Sci-fi');
    await userEvent.click(screen.getByRole('button', { name: 'Add shelf' }));
    await waitFor(() =>
      expect(calls[0]).toMatchObject({ method: 'POST', body: { name: 'Sci-fi' } }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await userEvent.click(screen.getByRole('button', { name: 'Delete shelf (books stay)' }));
    await waitFor(() =>
      expect(calls[1]).toMatchObject({ url: '/api/v1/shelves/s1', method: 'DELETE' }),
    );
  });
});

describe('NotesPanel and SessionList', () => {
  it('saves a quote with a page', async () => {
    const calls = mockFetch({ status: 201, body: { note: {} } });
    render(<NotesPanel bookId="b1" notes={[]} unit="pages" length={300} />);
    await userEvent.selectOptions(screen.getByLabelText('Kind'), 'QUOTE');
    await userEvent.type(screen.getByLabelText('Page'), '42');
    await userEvent.type(screen.getByLabelText('Text'), 'A line worth keeping');
    await userEvent.click(screen.getByRole('button', { name: 'Save note' }));
    await waitFor(() =>
      expect(calls[0]).toMatchObject({
        url: '/api/v1/books/b1/notes',
        body: { kind: 'QUOTE', page: 42, text: 'A line worth keeping' },
      }),
    );
  });

  it('shows replayed units, re-reads and deletes a session', async () => {
    const calls = mockFetch({ body: { read: {} } });
    render(
      <SessionList
        unit="pages"
        sessions={[
          {
            id: 's2',
            date: '2027-01-12',
            startPosition: 120,
            endPosition: 120,
            units: 0,
            minutes: 30,
            note: '',
          },
          {
            id: 's1',
            date: '2027-01-11',
            startPosition: 0,
            endPosition: 120,
            units: 120,
            minutes: null,
            note: 'Great start',
          },
        ]}
      />,
    );
    expect(screen.getByText(/re-read, 30 min/)).toBeInTheDocument();
    expect(screen.getByText(/\+120 pages/)).toBeInTheDocument();
    expect(screen.getByText('Great start')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Delete session on 11 Jan 2027' }));
    await waitFor(() =>
      expect(calls[0]).toMatchObject({ url: '/api/v1/reading-sessions/s1', method: 'DELETE' }),
    );
  });
});
