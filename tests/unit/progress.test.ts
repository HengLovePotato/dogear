import {
  percent,
  positionAsOf,
  replay,
  resolveEndPosition,
  type SessionInput,
} from '@/domain/progress';

let seq = 0;
function s(
  date: string,
  endPosition: number,
  minutes: number | null = null,
  at?: string,
): SessionInput {
  seq += 1;
  return {
    id: `s${String(seq).padStart(3, '0')}`,
    date,
    endPosition,
    minutes,
    createdAt: new Date(at ?? `${date}T12:00:00Z`),
  };
}

describe('replay', () => {
  it('is empty without sessions', () => {
    const r = replay([]);
    expect(r.position).toBe(0);
    expect(r.sessions).toEqual([]);
    expect(r.lastDate).toBeNull();
  });

  it('turns end positions into units read per session and per day', () => {
    const r = replay([s('2027-01-01', 40), s('2027-01-02', 95, 45), s('2027-01-02', 120, 20)]);
    expect(r.position).toBe(120);
    expect(r.sessions.map((x) => [x.startPosition, x.units])).toEqual([
      [0, 40],
      [40, 55],
      [95, 25],
    ]);
    expect(r.unitsByDate.get('2027-01-02')).toBe(80);
    expect(r.minutesByDate.get('2027-01-02')).toBe(65);
    expect(r.lastDate).toBe('2027-01-02');
  });

  it('orders by date, then entry time, regardless of input order', () => {
    const later = s('2027-01-05', 200);
    const backdated = s('2027-01-03', 150, null, '2027-01-06T09:00:00Z');
    const first = s('2027-01-01', 50);
    const r = replay([later, backdated, first]);
    expect(r.sessions.map((x) => x.id)).toEqual([first.id, backdated.id, later.id]);
    expect(r.sessions.map((x) => x.units)).toEqual([50, 100, 50]);
  });

  it('never counts re-read pages twice', () => {
    const r = replay([s('2027-01-01', 100), s('2027-01-02', 60), s('2027-01-03', 130)]);
    expect(r.sessions.map((x) => x.units)).toEqual([100, 0, 30]);
    expect(r.position).toBe(130);
  });

  it('breaks same-date, same-time ties by id so the replay is stable', () => {
    const a = {
      id: 'a',
      date: '2027-01-01',
      endPosition: 10,
      minutes: null,
      createdAt: new Date(0),
    };
    const b = {
      id: 'b',
      date: '2027-01-01',
      endPosition: 30,
      minutes: null,
      createdAt: new Date(0),
    };
    expect(replay([b, a]).sessions.map((x) => x.units)).toEqual([10, 20]);
  });
});

describe('positionAsOf', () => {
  const sessions = [s('2027-01-01', 40), s('2027-01-03', 90), s('2027-01-05', 150)];
  it('is the furthest position up to and including the date', () => {
    expect(positionAsOf(sessions, '2026-12-31')).toBe(0);
    expect(positionAsOf(sessions, '2027-01-03')).toBe(90);
    expect(positionAsOf(sessions, '2027-01-04')).toBe(90);
    expect(positionAsOf(sessions, '2027-02-01')).toBe(150);
  });
});

describe('resolveEndPosition', () => {
  const sessions = [s('2027-01-01', 40), s('2027-01-05', 150)];

  it('adds an amount to the position on that date', () => {
    expect(resolveEndPosition({ amount: 30 }, sessions, '2027-01-06', 300)).toEqual({
      ok: true,
      endPosition: 180,
      startPosition: 150,
    });
    expect(resolveEndPosition({ amount: 30 }, sessions, '2027-01-03', 300)).toMatchObject({
      endPosition: 70,
    });
  });

  it('accepts an explicit end position ahead of where you were', () => {
    expect(resolveEndPosition({ endPosition: 151 }, sessions, '2027-01-06', 300)).toMatchObject({
      ok: true,
      endPosition: 151,
    });
  });

  it('rejects positions that are not ahead', () => {
    expect(resolveEndPosition({ endPosition: 150 }, sessions, '2027-01-06', 300)).toEqual({
      ok: false,
      reason: 'NOT_AHEAD',
      position: 150,
    });
  });

  it('rejects positions past the end of the book', () => {
    expect(resolveEndPosition({ endPosition: 301 }, sessions, '2027-01-06', 300)).toMatchObject({
      ok: false,
      reason: 'PAST_END',
    });
    expect(resolveEndPosition({ amount: 151 }, sessions, '2027-01-06', 300)).toMatchObject({
      reason: 'PAST_END',
    });
  });

  it('allows the last page exactly', () => {
    expect(resolveEndPosition({ endPosition: 300 }, sessions, '2027-01-06', 300).ok).toBe(true);
  });
});

describe('percent', () => {
  it('rounds down to one decimal and caps at 100', () => {
    expect(percent(0, 300)).toBe(0);
    expect(percent(1, 3)).toBe(33.3);
    expect(percent(299, 300)).toBe(99.6);
    expect(percent(300, 300)).toBe(100);
    expect(percent(10, 0)).toBe(0);
  });
});
