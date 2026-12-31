import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LogSessionForm } from '@/components/log-session-form';
import { mockFetch } from './fetch-mock';
import { router } from './setup';

const props = {
  readId: 'r1',
  title: 'Middlemarch',
  unit: 'pages' as const,
  position: 452,
  length: 880,
  today: '2027-01-15',
  startedOn: '2027-01-01',
};

describe('LogSessionForm', () => {
  it('logs "I am on page N" with today’s date and refreshes', async () => {
    const calls = mockFetch({ status: 201, body: { session: { units: 20 }, reachedEnd: false } });
    render(<LogSessionForm {...props} />);
    await userEvent.type(screen.getByLabelText('Current page'), '472');
    await userEvent.click(screen.getByRole('button', { name: 'Log' }));
    expect(await screen.findByText('Logged 20 pages')).toBeInTheDocument();
    expect(calls[0]).toEqual({
      url: '/api/v1/reads/r1/sessions',
      method: 'POST',
      body: { endPosition: 472, date: '2027-01-15', minutes: null, note: '' },
    });
    expect(router.refresh).toHaveBeenCalled();
  });

  it('switches to "I read N pages" and sends minutes, an earlier day and a note', async () => {
    const calls = mockFetch({ status: 201, body: { session: { units: 30 }, reachedEnd: false } });
    render(<LogSessionForm {...props} />);
    await userEvent.click(screen.getByRole('button', { name: 'I read' }));
    await userEvent.type(screen.getByLabelText('pages read'), '30');
    await userEvent.click(screen.getByRole('button', { name: 'Time, date, note' }));
    await userEvent.type(screen.getByLabelText('Minutes spent'), '40');
    fireEvent.change(screen.getByLabelText('Day'), { target: { value: '2027-01-14' } });
    await userEvent.type(screen.getByLabelText('Note'), 'On the train');
    await userEvent.click(screen.getByRole('button', { name: 'Log' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]!.body).toEqual({
      amount: 30,
      date: '2027-01-14',
      minutes: 40,
      note: 'On the train',
    });
  });

  it('validates before sending and shows the server’s reason', async () => {
    const calls = mockFetch({
      status: 422,
      body: { error: { code: 'NOT_AHEAD', message: 'You were already at page 452 by then' } },
    });
    render(<LogSessionForm {...props} />);
    await userEvent.type(screen.getByLabelText('Current page'), 'abc');
    await userEvent.click(screen.getByRole('button', { name: 'Log' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a whole number');
    expect(calls).toHaveLength(0);
    await userEvent.clear(screen.getByLabelText('Current page'));
    await userEvent.type(screen.getByLabelText('Current page'), '400');
    await userEvent.click(screen.getByRole('button', { name: 'Log' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('already at page 452');
  });

  it('accepts hours:minutes for audiobooks', async () => {
    const calls = mockFetch({ status: 201, body: { session: { units: 25 }, reachedEnd: false } });
    render(<LogSessionForm {...props} unit="minutes" position={180} length={600} />);
    await userEvent.type(screen.getByLabelText('Current minute'), '3:25');
    await userEvent.click(screen.getByRole('button', { name: 'Log' }));
    await waitFor(() => expect(calls[0]?.body.endPosition).toBe(205));
    expect(await screen.findByText('Logged 25 min')).toBeInTheDocument();
  });

  it('offers to finish the book when the last page is reached', async () => {
    const calls = mockFetch(
      { status: 201, body: { session: { units: 428 }, reachedEnd: true } },
      { status: 200, body: { read: {} } },
    );
    render(<LogSessionForm {...props} />);
    await userEvent.type(screen.getByLabelText('Current page'), '880');
    await userEvent.click(screen.getByRole('button', { name: 'Log' }));
    expect(await screen.findByText(/You reached the end of Middlemarch/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Mark as finished' }));
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1]).toMatchObject({
      url: '/api/v1/reads/r1/transitions',
      body: { action: 'finish' },
    });
  });
});
