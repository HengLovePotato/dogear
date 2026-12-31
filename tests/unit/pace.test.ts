import { forecast } from '@/domain/pace';

const days = (entries: Record<string, number>) => new Map(Object.entries(entries));

describe('forecast', () => {
  it('has no forecast without recent reading', () => {
    const f = forecast({
      length: 300,
      position: 100,
      startedOn: '2026-11-01',
      today: '2027-01-10',
      unitsByDate: days({ '2026-12-01': 100 }),
    });
    expect(f.pacePerDay).toBe(0);
    expect(f.forecastDate).toBeNull();
    expect(f.remaining).toBe(200);
  });

  it('spreads the last 14 days of reading over calendar days', () => {
    // 140 pages in the window ending today = 10 a day; 100 left; already read today.
    const f = forecast({
      length: 400,
      position: 300,
      startedOn: '2026-12-01',
      today: '2027-01-14',
      unitsByDate: days({ '2027-01-01': 70, '2027-01-14': 70, '2026-12-31': 500 }),
    });
    expect(f.windowDays).toBe(14);
    expect(f.pacePerDay).toBe(10);
    expect(f.readToday).toBe(true);
    expect(f.forecastDate).toBe('2027-01-24'); // 10 more days starting tomorrow
  });

  it('counts today as available when you have not read yet', () => {
    const f = forecast({
      length: 400,
      position: 300,
      startedOn: '2026-12-01',
      today: '2027-01-15',
      unitsByDate: days({ '2027-01-02': 140 }),
    });
    expect(f.readToday).toBe(false);
    expect(f.forecastDate).toBe('2027-01-24'); // today + 9 more days
  });

  it('uses a shorter window for a read that started recently', () => {
    const f = forecast({
      length: 300,
      position: 60,
      startedOn: '2027-01-09',
      today: '2027-01-10',
      unitsByDate: days({ '2027-01-09': 30, '2027-01-10': 30 }),
    });
    expect(f.windowDays).toBe(2);
    expect(f.pacePerDay).toBe(30);
    expect(f.forecastDate).toBe('2027-01-18'); // 240 / 30 = 8 days from tomorrow
  });

  it('is today when the book is done', () => {
    const f = forecast({
      length: 300,
      position: 300,
      startedOn: '2027-01-01',
      today: '2027-01-10',
      unitsByDate: days({}),
    });
    expect(f.forecastDate).toBe('2027-01-10');
    expect(f.remaining).toBe(0);
  });

  describe('finish-by target', () => {
    const base = {
      length: 300,
      position: 100,
      startedOn: '2027-01-01',
      today: '2027-01-10',
      unitsByDate: days({ '2027-01-05': 100 }), // 10/day over 10 days
    };

    it('says how much a day you need and whether the forecast makes it', () => {
      const ok = forecast({ ...base, targetDate: '2027-02-28' });
      expect(ok.target).toEqual({ date: '2027-02-28', daysLeft: 50, perDay: 4, state: 'ON_TRACK' });
      const behind = forecast({ ...base, targetDate: '2027-01-19' });
      expect(behind.target).toMatchObject({ daysLeft: 10, perDay: 20, state: 'BEHIND' });
    });

    it('starts counting tomorrow once you have read today', () => {
      const f = forecast({
        ...base,
        unitsByDate: days({ '2027-01-10': 100 }),
        targetDate: '2027-01-11',
      });
      expect(f.target).toMatchObject({ daysLeft: 1, perDay: 200 });
    });

    it('is overdue once the date has passed, and done once finished', () => {
      expect(forecast({ ...base, targetDate: '2027-01-09' }).target).toMatchObject({
        state: 'OVERDUE',
        perDay: null,
      });
      expect(forecast({ ...base, position: 300, targetDate: '2027-01-09' }).target).toMatchObject({
        state: 'DONE',
        perDay: 0,
      });
    });
  });
});
