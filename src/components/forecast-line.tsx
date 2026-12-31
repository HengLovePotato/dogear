import { daysBetween } from '@/domain/dates';
import type { Forecast } from '@/domain/pace';
import { formatDate, formatUnits, relativeDay, type Unit } from '@/lib/format';
import { Badge } from './ui';

const TARGET_TONE = {
  ON_TRACK: 'emerald',
  BEHIND: 'amber',
  OVERDUE: 'rose',
  DONE: 'emerald',
} as const;
const TARGET_LABEL = { ON_TRACK: 'On track', BEHIND: 'Behind', OVERDUE: 'Overdue', DONE: 'Done' };

function finishText(date: string, today: string): string {
  if (daysBetween(today, date) <= 13) return relativeDay(date, today);
  return `around ${formatDate(date, date.slice(0, 4) !== today.slice(0, 4))}`;
}

/** "About 18 pages a day — you'll finish around 14 Feb", plus the finish-by target if set. */
export function ForecastLine({
  forecast,
  unit,
  today,
}: {
  forecast: Forecast;
  unit: Unit;
  today: string;
}) {
  const pace = Math.round(forecast.pacePerDay);
  return (
    <div className="space-y-1 text-sm text-stone-600">
      {forecast.remaining === 0 ? (
        <p>You’re at the end — mark it finished.</p>
      ) : forecast.forecastDate ? (
        <p>
          About {formatUnits(Math.max(1, pace), unit)} a day lately — you’ll finish{' '}
          <strong className="font-semibold text-stone-800">
            {finishText(forecast.forecastDate, today)}
          </strong>
          .
        </p>
      ) : (
        <p>No reading in the last two weeks, so no forecast yet. Log a session to get one.</p>
      )}
      {forecast.target ? (
        <p className="flex flex-wrap items-center gap-2">
          <Badge tone={TARGET_TONE[forecast.target.state]}>
            {TARGET_LABEL[forecast.target.state]}
          </Badge>
          <span>
            Finish by {formatDate(forecast.target.date, false)}
            {forecast.target.perDay
              ? `: ${formatUnits(forecast.target.perDay, unit)} a day`
              : forecast.target.state === 'OVERDUE'
                ? ' has passed'
                : ''}
          </span>
        </p>
      ) : null}
    </div>
  );
}
