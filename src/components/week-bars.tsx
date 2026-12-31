import { formatDate } from '@/lib/format';

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Seven small bars: pages read (and audio minutes) on each of the last seven days. */
export function WeekBars({
  days,
}: {
  days: Array<{ date: string; pages: number; audioMinutes: number }>;
}) {
  const max = Math.max(1, ...days.map((d) => d.pages + d.audioMinutes));
  return (
    <ul className="flex h-28 gap-1.5" aria-label="Reading in the last seven days">
      {days.map((d) => {
        const total = d.pages + d.audioMinutes;
        const label = `${formatDate(d.date, false)}: ${d.pages} pages${d.audioMinutes ? `, ${d.audioMinutes} min listened` : ''}`;
        return (
          <li key={d.date} className="flex flex-1 flex-col items-center gap-1" title={label}>
            <span className="sr-only">{label}</span>
            <div className="flex w-full flex-1 flex-col justify-end overflow-hidden rounded-md bg-stone-100">
              {d.audioMinutes ? (
                <div
                  className="bg-cover-ochre/80"
                  style={{ height: `${(d.audioMinutes / max) * 100}%` }}
                />
              ) : null}
              {d.pages ? (
                <div className="bg-ribbon-500" style={{ height: `${(d.pages / max) * 100}%` }} />
              ) : null}
            </div>
            <span className="text-[11px] text-stone-500" aria-hidden="true">
              {total === 0 ? '·' : DAY[new Date(`${d.date}T00:00:00Z`).getUTCDay()]}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
