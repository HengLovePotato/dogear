import { formatDate, formatDuration } from '@/lib/format';
import { BarChart } from './bar-chart';

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dow = (iso: string) => DAY[new Date(`${iso}T00:00:00Z`).getUTCDay()]!;

/**
 * The last seven days: pages read, and — only if there was any — minutes listened as a second,
 * separate chart (different units never share a scale).
 */
export function WeekBars({
  days,
}: {
  days: Array<{ date: string; pages: number; audioMinutes: number }>;
}) {
  const hasAudio = days.some((d) => d.audioMinutes > 0);
  return (
    <div className="space-y-4">
      <div>
        <p className="mb-1 text-xs font-medium text-stone-500">Pages, last 7 days</p>
        <BarChart
          label="Pages read in the last seven days"
          height="h-20"
          bars={days.map((d) => ({
            key: d.date,
            label: dow(d.date),
            value: d.pages,
            detail: `${formatDate(d.date, false)}: ${d.pages} pages`,
          }))}
        />
      </div>
      {hasAudio ? (
        <div>
          <p className="mb-1 text-xs font-medium text-stone-500">Listening, last 7 days</p>
          <BarChart
            label="Minutes listened in the last seven days"
            height="h-12"
            color="bg-cover-ochre"
            bars={days.map((d) => ({
              key: d.date,
              label: dow(d.date),
              value: d.audioMinutes,
              detail: `${formatDate(d.date, false)}: ${formatDuration(d.audioMinutes)}`,
            }))}
          />
        </div>
      ) : null}
    </div>
  );
}
