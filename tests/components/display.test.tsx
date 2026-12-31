import { render, screen } from '@testing-library/react';
import { BarChart } from '@/components/bar-chart';
import { BookCover } from '@/components/book-cover';
import { ForecastLine } from '@/components/forecast-line';
import { GoalChart } from '@/components/goal-chart';
import { GoalSummary, goalSentence } from '@/components/goal-summary';
import { RatingInput } from '@/components/rating-input';
import { StatusBadge } from '@/components/status-badge';
import { goalPace } from '@/domain/goal';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';

const forecast = {
  remaining: 240,
  pacePerDay: 18.4,
  windowDays: 14,
  forecastDate: '2027-01-28',
  readToday: true,
  target: null,
};

describe('ForecastLine', () => {
  it('says the pace and a relative finish date when it is close', () => {
    render(<ForecastLine forecast={forecast} unit="pages" today="2027-01-15" />);
    expect(screen.getByText(/About 18 pages a day lately/)).toBeInTheDocument();
    expect(screen.getByText('in 13 days')).toBeInTheDocument();
  });

  it('gives a date further out, and target status', () => {
    render(
      <ForecastLine
        forecast={{
          ...forecast,
          forecastDate: '2027-03-02',
          target: { date: '2027-02-28', daysLeft: 45, perDay: 6, state: 'BEHIND' },
        }}
        unit="pages"
        today="2027-01-15"
      />,
    );
    expect(screen.getByText('around 2 Mar')).toBeInTheDocument();
    expect(screen.getByText('Behind')).toBeInTheDocument();
    expect(screen.getByText(/Finish by 28 Feb: 6 pages a day/)).toBeInTheDocument();
  });

  it('explains when there is no forecast, in minutes for audiobooks', () => {
    const { rerender } = render(
      <ForecastLine
        forecast={{ ...forecast, pacePerDay: 0, forecastDate: null }}
        unit="minutes"
        today="2027-01-15"
      />,
    );
    expect(screen.getByText(/no forecast yet/)).toBeInTheDocument();
    rerender(
      <ForecastLine forecast={{ ...forecast, pacePerDay: 75 }} unit="minutes" today="2027-01-15" />,
    );
    expect(screen.getByText(/About 1 h 15 min a day/)).toBeInTheDocument();
  });
});

describe('goal display', () => {
  it('describes each state in words', () => {
    const p = (finished: number, today = '2027-07-01') =>
      goalPace({ year: 2027, targetBooks: 24, finished, today });
    expect(goalSentence(p(14))).toBe('2 books ahead of schedule.');
    expect(goalSentence(p(10))).toMatch(/^2 books behind — about 0.5 a week/);
    expect(goalSentence(p(12))).toBe('Right on pace.');
    expect(goalSentence(p(25))).toBe('Goal reached, and 1 book beyond it.');
    expect(goalSentence(p(20, '2028-01-01'))).toBe('Finished 20 of 24.');
  });

  it('renders progress with a labelled bar and badge', () => {
    render(
      <GoalSummary
        pace={goalPace({ year: 2027, targetBooks: 24, finished: 14, today: '2027-07-01' })}
      />,
    );
    expect(screen.getByRole('progressbar', { name: '14 of 24 books' })).toHaveAttribute(
      'aria-valuenow',
      '58',
    );
    expect(screen.getByText('Ahead')).toBeInTheDocument();
  });

  it('draws the goal chart with direct labels and a table', () => {
    const cumulative = [2, 3, 5, 7, 9, 12, null, null, null, null, null, null];
    render(<GoalChart cumulative={cumulative} target={24} />);
    expect(screen.getByRole('img', { name: /against a target of 24/ })).toBeInTheDocument();
    expect(screen.getByText('Target 24')).toBeInTheDocument();
    expect(screen.getByText('You: 12')).toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(13);
  });
});

describe('small pieces', () => {
  it('renders bar charts with per-bar descriptions and an optional table', () => {
    render(
      <BarChart
        label="Books per month"
        table
        bars={[
          { key: '1', label: 'J', value: 2, detail: 'Jan: 2 books' },
          { key: '2', label: 'F', value: 0, detail: 'Feb: 0 books' },
        ]}
      />,
    );
    expect(screen.getByRole('list', { name: 'Books per month' })).toBeInTheDocument();
    expect(screen.getByRole('listitem', { name: 'Jan: 2 books' })).toBeInTheDocument();
    expect(screen.getByText('Show as table')).toBeInTheDocument();
  });

  it('labels statuses and hides decorative covers from screen readers', () => {
    const { container } = render(
      <>
        <StatusBadge status="ABANDONED" />
        <BookCover title="Circe" author="Madeline Miller" color="CLARET" />
      </>,
    );
    expect(screen.getByText('Did not finish')).toBeInTheDocument();
    expect(container.querySelector('[aria-hidden="true"]')).toHaveTextContent('Circe');
  });

  it('toggles a star rating', async () => {
    const onChange = vi.fn();
    const { rerender } = render(<RatingInput value={null} onChange={onChange} />);
    await userEvent.click(screen.getByRole('radio', { name: '3 stars' }));
    expect(onChange).toHaveBeenLastCalledWith(3);
    rerender(<RatingInput value={3} onChange={onChange} />);
    expect(screen.getByRole('radio', { name: '3 stars' })).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(screen.getByRole('radio', { name: '3 stars' }));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });
});
