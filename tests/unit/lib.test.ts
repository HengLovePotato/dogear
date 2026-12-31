import {
  clock,
  formatDate,
  formatDuration,
  formatPosition,
  formatUnits,
  parsePosition,
  plural,
  relativeDay,
  stars,
} from '@/lib/format';
import { isValidIsbn, normalizeIsbn } from '@/lib/isbn';
import { CreateBookInput, GoalInput, LogSessionInput, TransitionInput } from '@/lib/schemas';

describe('format', () => {
  it('formats dates and relative days', () => {
    expect(formatDate('2027-01-04')).toBe('4 Jan 2027');
    expect(formatDate('2027-12-31', false)).toBe('31 Dec');
    expect(relativeDay('2027-01-15', '2027-01-15')).toBe('today');
    expect(relativeDay('2027-01-14', '2027-01-15')).toBe('yesterday');
    expect(relativeDay('2027-01-16', '2027-01-15')).toBe('tomorrow');
    expect(relativeDay('2027-01-20', '2027-01-15')).toBe('in 5 days');
    expect(relativeDay('2027-01-05', '2027-01-15')).toBe('10 days ago');
    expect(relativeDay('2027-03-01', '2027-01-15')).toBe('1 Mar');
    expect(relativeDay('2026-03-01', '2027-01-15')).toBe('1 Mar 2026');
  });

  it('formats units, durations and positions', () => {
    expect(plural(1, 'book')).toBe('1 book');
    expect(plural(1200, 'page')).toBe('1,200 pages');
    expect(formatDuration(45)).toBe('45 min');
    expect(formatDuration(120)).toBe('2 h');
    expect(formatDuration(75)).toBe('1 h 15 min');
    expect(clock(205)).toBe('3:25');
    expect(formatUnits(30, 'pages')).toBe('30 pages');
    expect(formatUnits(30, 'minutes')).toBe('30 min');
    expect(formatPosition(212, 1320, 'pages')).toBe('p. 212 of 1,320');
    expect(formatPosition(205, 580, 'minutes')).toBe('3:25 of 9:40');
    expect(stars(3)).toBe('★★★☆☆');
    expect(stars(null)).toBe('');
  });

  it('parses positions, including hours:minutes for audiobooks', () => {
    expect(parsePosition(' 212 ', 'pages')).toBe(212);
    expect(parsePosition('0', 'pages')).toBeNull();
    expect(parsePosition('3:25', 'pages')).toBeNull();
    expect(parsePosition('3:25', 'minutes')).toBe(205);
    expect(parsePosition('3h05', 'minutes')).toBe(185);
    expect(parsePosition('3h 5min', 'minutes')).toBe(185);
    expect(parsePosition('3:75', 'minutes')).toBeNull();
    expect(parsePosition('12.5', 'pages')).toBeNull();
  });
});

describe('isbn', () => {
  it('normalises and checks ISBN-10 and ISBN-13 check digits', () => {
    expect(normalizeIsbn(' 978-0-306-40615-7 ')).toBe('9780306406157');
    expect(isValidIsbn('9780306406157')).toBe(true);
    expect(isValidIsbn('9780306406158')).toBe(false);
    expect(isValidIsbn('080442957X')).toBe(true);
    expect(isValidIsbn('0804429570')).toBe(false);
    expect(isValidIsbn('12345')).toBe(false);
  });
});

describe('schemas', () => {
  it('fills book defaults and requires a finish date for finished books', () => {
    const ok = CreateBookInput.parse({ title: '  Dune ', length: 688 });
    expect(ok).toMatchObject({
      title: 'Dune',
      format: 'PRINT',
      status: 'WANT_TO_READ',
      coverColor: 'NAVY',
      shelfIds: [],
    });
    const missing = CreateBookInput.safeParse({ title: 'Dune', length: 688, status: 'FINISHED' });
    expect(missing.success).toBe(false);
  });

  it('wants exactly one of endPosition and amount', () => {
    expect(LogSessionInput.safeParse({ endPosition: 10 }).success).toBe(true);
    expect(LogSessionInput.safeParse({ amount: 10 }).success).toBe(true);
    expect(LogSessionInput.safeParse({}).success).toBe(false);
    expect(LogSessionInput.safeParse({ amount: 1, endPosition: 2 }).success).toBe(false);
    expect(LogSessionInput.safeParse({ amount: 1, date: '2027-02-30' }).success).toBe(false);
  });

  it('validates transitions by action and goals', () => {
    expect(TransitionInput.parse({ action: 'finish' })).toEqual({
      action: 'finish',
      logRemaining: true,
    });
    expect(TransitionInput.safeParse({ action: 'finish', rating: 6 }).success).toBe(false);
    expect(TransitionInput.safeParse({ action: 'teleport' }).success).toBe(false);
    expect(GoalInput.parse({ targetBooks: 12 })).toEqual({ targetBooks: 12, targetPages: null });
  });
});
