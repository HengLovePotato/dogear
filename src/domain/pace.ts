/**
 * Finish-date forecasts and "finish by" targets for one read.
 *
 * Pace is new units per calendar day over the last 14 days (or since the read started, if that's
 * more recent). Calendar days, not reading days, because a forecast should account for the days
 * you don't pick the book up. A day you haven't read yet still counts as available: if you haven't
 * read today, today is the first day of the forecast; if you have, tomorrow is.
 */
import { addDays, daysBetween, maxDate, type IsoDate } from './dates';

export const PACE_WINDOW_DAYS = 14;

export interface ForecastInput {
  length: number;
  position: number;
  startedOn: IsoDate | null;
  today: IsoDate;
  unitsByDate: ReadonlyMap<IsoDate, number>;
  targetDate?: IsoDate | null;
  windowDays?: number;
}

export interface Forecast {
  remaining: number;
  /** Units per calendar day over the window; 0 when nothing was read in it. */
  pacePerDay: number;
  windowDays: number;
  /** Expected finish date at the current pace, or null without recent reading. */
  forecastDate: IsoDate | null;
  readToday: boolean;
  target: TargetStatus | null;
}

export interface TargetStatus {
  date: IsoDate;
  /** Days still available to read, today included unless already read. */
  daysLeft: number;
  /** Units a day needed to finish on time (0 once finished; null when the date has passed). */
  perDay: number | null;
  state: 'ON_TRACK' | 'BEHIND' | 'OVERDUE' | 'DONE';
}

export function forecast(input: ForecastInput): Forecast {
  const { length, position, startedOn, today, unitsByDate } = input;
  const remaining = Math.max(0, length - position);
  const readToday = (unitsByDate.get(today) ?? 0) > 0;
  const windowLength = input.windowDays ?? PACE_WINDOW_DAYS;
  const defaultStart = addDays(today, -(windowLength - 1));
  const windowStart = startedOn ? maxDate(defaultStart, startedOn) : defaultStart;
  const windowDays = Math.max(1, daysBetween(windowStart, today) + 1);

  let units = 0;
  for (const [date, u] of unitsByDate) if (date >= windowStart && date <= today) units += u;
  const pacePerDay = units / windowDays;

  let forecastDate: IsoDate | null = null;
  if (remaining === 0) forecastDate = today;
  else if (pacePerDay > 0) {
    // remaining ÷ (units ÷ windowDays), in integers so 42.0000001 never rounds up to 43.
    const daysNeeded = Math.ceil((remaining * windowDays) / units);
    forecastDate = addDays(today, readToday ? daysNeeded : daysNeeded - 1);
  }

  let target: TargetStatus | null = null;
  if (input.targetDate) {
    const t = input.targetDate;
    const daysLeft = Math.max(0, daysBetween(today, t) + (readToday ? 0 : 1));
    if (remaining === 0) target = { date: t, daysLeft, perDay: 0, state: 'DONE' };
    else if (daysLeft === 0) target = { date: t, daysLeft, perDay: null, state: 'OVERDUE' };
    else {
      const onTrack = forecastDate !== null && forecastDate <= t;
      target = {
        date: t,
        daysLeft,
        perDay: Math.ceil(remaining / daysLeft),
        state: onTrack ? 'ON_TRACK' : 'BEHIND',
      };
    }
  }

  return {
    remaining,
    pacePerDay: Math.round(pacePerDay * 10) / 10,
    windowDays,
    forecastDate,
    readToday,
    target,
  };
}
