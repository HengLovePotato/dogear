import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReadActions } from '@/components/read-actions';
import { mockFetch } from './fetch-mock';

const reading = {
  id: 'r1',
  status: 'READING' as const,
  allowedActions: ['pause', 'finish', 'abandon'] as Array<'pause' | 'finish' | 'abandon'>,
  startedOn: '2027-01-01',
  lastSessionOn: '2027-01-10',
  targetDate: null,
};

describe('ReadActions', () => {
  it('shows only the actions the state machine allows', () => {
    render(<ReadActions bookId="b1" read={reading} canStartNew={false} today="2027-01-15" />);
    expect(screen.getByRole('button', { name: 'Finish' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Did not finish' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Resume' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Read again' })).not.toBeInTheDocument();
  });

  it('finishes with a date, rating, review and the remaining-pages choice', async () => {
    const calls = mockFetch({ body: { read: {} } });
    render(<ReadActions bookId="b1" read={reading} canStartNew={false} today="2027-01-15" />);
    await userEvent.click(screen.getByRole('button', { name: 'Finish' }));
    expect(screen.getByLabelText('Finished on')).toHaveAttribute('min', '2027-01-10');
    await userEvent.click(screen.getByRole('radio', { name: '4 stars' }));
    await userEvent.type(screen.getByLabelText('Review (optional)'), 'Wonderful');
    await userEvent.click(screen.getByLabelText(/Count any pages/));
    await userEvent.click(screen.getByRole('button', { name: 'Mark as finished' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toEqual({
      url: '/api/v1/reads/r1/transitions',
      method: 'POST',
      body: {
        action: 'finish',
        date: '2027-01-15',
        rating: 4,
        review: 'Wonderful',
        logRemaining: false,
      },
    });
  });

  it('records a did-not-finish with a reason and surfaces errors', async () => {
    const calls = mockFetch({
      status: 422,
      body: {
        error: { code: 'BEFORE_LAST_SESSION', message: 'You logged a session after that date' },
      },
    });
    render(<ReadActions bookId="b1" read={reading} canStartNew={false} today="2027-01-15" />);
    await userEvent.click(screen.getByRole('button', { name: 'Did not finish' }));
    await userEvent.type(screen.getByLabelText('Why? (optional)'), 'Not for me');
    await userEvent.click(screen.getByRole('button', { name: 'Mark as did not finish' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You logged a session after that date',
    );
    expect(calls[0]!.body).toMatchObject({ action: 'abandon', reason: 'Not for me' });
  });

  it('offers read again and reopen for a finished read', async () => {
    const calls = mockFetch({ status: 201, body: { read: {} } });
    render(
      <ReadActions
        bookId="b1"
        read={{ ...reading, status: 'FINISHED', allowedActions: ['reopen'] }}
        canStartNew
        today="2027-01-15"
      />,
    );
    expect(screen.getByRole('button', { name: 'Reopen (undo finish)' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Read again' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toMatchObject({ url: '/api/v1/books/b1/reads', body: { status: 'READING' } });
  });

  it('sets a finish-by date', async () => {
    const calls = mockFetch({ body: { read: {} } });
    render(<ReadActions bookId="b1" read={reading} canStartNew={false} today="2027-01-15" />);
    await userEvent.click(screen.getByRole('button', { name: 'Set a finish-by date' }));
    await userEvent.type(screen.getByLabelText('Finish by'), '2027-02-01');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(calls[0]).toMatchObject({
        url: '/api/v1/reads/r1',
        method: 'PATCH',
        body: { targetDate: '2027-02-01' },
      }),
    );
  });
});
