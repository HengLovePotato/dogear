import {
  addDays,
  dayOfYear,
  daysBetween,
  daysInYear,
  fromDbDate,
  isIsoDate,
  isValidTimeZone,
  localDate,
} from '@/domain/dates';
import { median, yearStats, type FinishedReadFact, type SessionFact } from '@/domain/stats';

describe('dates', () => {
  it('validates ISO dates strictly', () => {
    expect(isIsoDate('2027-01-01')).toBe(true);
    expect(isIsoDate('2028-02-29')).toBe(true);
    expect(isIsoDate('2027-02-29')).toBe(false);
    expect(isIsoDate('2027-1-1')).toBe(false);
    expect(isIsoDate('nope')).toBe(false);
  });

  it('finds the local date in a time zone', () => {
    const at = new Date('2026-12-31T20:46:00Z');
    expect(localDate(at, 'UTC')).toBe('2026-12-31');
    expect(localDate(at, 'Asia/Kuala_Lumpur')).toBe('2027-01-01');
    expect(localDate(at, 'America/Los_Angeles')).toBe('2026-12-31');
  });

  it('does day arithmetic across DST changes and year ends', () => {
    expect(addDays('2027-03-13', 1)).toBe('2027-03-14');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
    expect(daysBetween('2027-01-01', '2027-12-31')).toBe(364);
    expect(dayOfYear('2028-12-31')).toBe(366);
    expect(daysInYear(2100)).toBe(365);
    expect(daysInYear(2000)).toBe(366);
    expect(fromDbDate(new Date('2027-05-04T00:00:00Z'))).toBe('2027-05-04');
  });

  it('checks IANA time zones', () => {
    expect(isValidTimeZone('Europe/London')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus')).toBe(false);
  });
});

describe('yearStats', () => {
  const finished: FinishedReadFact[] = [
    {
      title: 'A',
      format: 'PRINT',
      length: 320,
      genre: 'Fiction',
      rating: 4,
      startedOn: '2027-01-02',
      finishedOn: '2027-01-20',
    },
    {
      title: 'B',
      format: 'AUDIO',
      length: 600,
      genre: 'History',
      rating: 5,
      startedOn: '2027-01-10',
      finishedOn: '2027-02-03',
    },
    {
      title: 'C',
      format: 'EBOOK',
      length: 512,
      genre: 'Fiction',
      rating: null,
      startedOn: '2027-02-01',
      finishedOn: '2027-02-10',
    },
    {
      title: 'D',
      format: 'PRINT',
      length: 900,
      genre: '',
      rating: 3,
      startedOn: '2026-12-01',
      finishedOn: '2026-12-30',
    },
  ];
  const sessions: SessionFact[] = [
    { date: '2027-01-02', format: 'PRINT', units: 60, minutes: 60 },
    { date: '2027-01-03', format: 'PRINT', units: 0, minutes: 15 },
    { date: '2027-01-10', format: 'AUDIO', units: 90, minutes: 90 },
    { date: '2027-02-01', format: 'EBOOK', units: 100, minutes: 120 },
    { date: '2027-02-02', format: 'EBOOK', units: 40, minutes: null },
    { date: '2026-12-30', format: 'PRINT', units: 500, minutes: null },
  ];

  it('totals books, pages, minutes and reading days for the year only', () => {
    const y = yearStats(2027, finished, sessions);
    expect(y).toMatchObject({ books: 3, pages: 200, audioMinutes: 90, readingDays: 5 });
    expect(y.formats).toEqual({ PRINT: 1, EBOOK: 1, AUDIO: 1 });
    expect(y.months[0]).toEqual({ month: 1, books: 1, pages: 60, audioMinutes: 90 });
    expect(y.months[1]).toMatchObject({ books: 2, pages: 140 });
    expect(y.bestMonth).toBe(2);
  });

  it('works out ratings, speed, genres and the longest book', () => {
    const y = yearStats(2027, finished, sessions);
    expect(y.averageRating).toBe(4.5);
    expect(y.pagesPerHour).toBe(53); // 160 pages in 180 timed minutes
    expect(y.medianDaysToFinish).toBe(19);
    expect(y.genres).toEqual([
      { genre: 'Fiction', books: 2 },
      { genre: 'History', books: 1 },
    ]);
    expect(y.longestBook).toEqual({ title: 'C', length: 512, format: 'EBOOK' });
  });

  it('is empty for a year without reading', () => {
    const y = yearStats(2030, finished, sessions);
    expect(y).toMatchObject({
      books: 0,
      pages: 0,
      averageRating: null,
      medianDaysToFinish: null,
      pagesPerHour: null,
      longestBook: null,
      bestMonth: null,
    });
    expect(y.genres).toEqual([]);
  });

  it('labels books without a genre', () => {
    expect(yearStats(2026, finished, sessions).genres).toEqual([
      { genre: 'Uncategorised', books: 1 },
    ]);
  });

  it('computes medians', () => {
    expect(median([])).toBeNull();
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
  });
});
