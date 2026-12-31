import { cumulativeByMonth, goalPace } from '@/domain/goal';
import { streaks } from '@/domain/streaks';

describe('goalPace', () => {
  it('expects a straight line through the year', () => {
    // 1 July 2027 is day 182 of 365: 24 × 182 / 365 ≈ 11.97 books expected.
    const g = goalPace({ year: 2027, targetBooks: 24, finished: 13, today: '2027-07-01' });
    expect(g.expected).toBe(12);
    expect(g.difference).toBe(1);
    expect(g.state).toBe('AHEAD');
    expect(g.projected).toBe(26);
    expect(g.remaining).toBe(11);
    expect(g.perWeekNeeded).toBe(0.4);
  });

  it('treats half a book either side as on pace', () => {
    expect(goalPace({ year: 2027, targetBooks: 24, finished: 12, today: '2027-07-01' }).state).toBe(
      'ON_PACE',
    );
    expect(goalPace({ year: 2027, targetBooks: 24, finished: 11, today: '2027-07-01' }).state).toBe(
      'BEHIND',
    );
  });

  it('handles the first day, a future year and leap years', () => {
    const jan1 = goalPace({ year: 2027, targetBooks: 365, finished: 0, today: '2027-01-01' });
    expect(jan1.expected).toBe(1);
    expect(jan1.state).toBe('BEHIND');
    const next = goalPace({ year: 2028, targetBooks: 12, finished: 0, today: '2027-06-01' });
    expect(next).toMatchObject({ state: 'NOT_STARTED', projected: null, daysInYear: 366 });
  });

  it('closes out past years as complete or missed', () => {
    expect(
      goalPace({ year: 2026, targetBooks: 20, finished: 22, today: '2027-01-01' }),
    ).toMatchObject({ state: 'COMPLETE', remaining: 0, perWeekNeeded: null, projected: 22 });
    expect(
      goalPace({ year: 2026, targetBooks: 20, finished: 18, today: '2027-01-01' }),
    ).toMatchObject({ state: 'MISSED', remaining: 2, perWeekNeeded: null });
  });

  it('is complete as soon as the target is reached', () => {
    expect(goalPace({ year: 2027, targetBooks: 5, finished: 5, today: '2027-03-01' }).state).toBe(
      'COMPLETE',
    );
  });
});

describe('cumulativeByMonth', () => {
  it('accumulates finished books and stops at the current month', () => {
    const dates = ['2027-01-03', '2027-01-20', '2027-03-02', '2026-12-31', '2027-05-01'];
    expect(cumulativeByMonth(dates, 2027, '2027-04-15')).toEqual([
      2,
      2,
      3,
      3,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
    ]);
    expect(cumulativeByMonth(dates, 2026, '2027-04-15').at(-1)).toBe(1);
  });
});

describe('streaks', () => {
  it('counts back from today when you have read today', () => {
    const s = streaks(['2027-01-08', '2027-01-09', '2027-01-10'], '2027-01-10');
    expect(s).toMatchObject({
      current: 3,
      longest: 3,
      readToday: true,
      longestEndedOn: '2027-01-10',
    });
  });

  it('keeps yesterday’s streak alive until midnight', () => {
    expect(streaks(['2027-01-08', '2027-01-09'], '2027-01-10')).toMatchObject({
      current: 2,
      readToday: false,
    });
  });

  it('is broken by a missed day', () => {
    expect(streaks(['2027-01-07', '2027-01-08'], '2027-01-10').current).toBe(0);
  });

  it('finds the longest run anywhere in the history, across month and year ends', () => {
    const days = ['2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-05'];
    expect(streaks(days, '2027-01-05')).toMatchObject({
      current: 1,
      longest: 4,
      longestEndedOn: '2027-01-01',
    });
  });

  it('ignores future dates and duplicates', () => {
    expect(streaks(['2027-01-10', '2027-01-10', '2027-01-11'], '2027-01-10')).toMatchObject({
      current: 1,
      longest: 1,
    });
    expect(streaks([], '2027-01-10')).toMatchObject({
      current: 0,
      longest: 0,
      longestEndedOn: null,
    });
  });
});
