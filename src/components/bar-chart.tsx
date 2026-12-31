import { cx } from './ui';

export interface Bar {
  key: string;
  /** Axis label under the bar. */
  label: string;
  value: number;
  /** Text for the tooltip and table, e.g. "Mar: 3 books". */
  detail: string;
}

/**
 * A single-series column chart in plain HTML: thin bars with rounded tops anchored to the
 * baseline, a hover/focus tooltip per bar, and an optional table view. One series per chart, so
 * pages and listening minutes are drawn as separate charts rather than stacked on one scale.
 */
export function BarChart({
  bars,
  label,
  color = 'bg-ribbon-500',
  height = 'h-40',
  table = false,
  valueHeader = 'Value',
}: {
  bars: Bar[];
  label: string;
  color?: string;
  height?: string;
  table?: boolean;
  valueHeader?: string;
}) {
  const max = Math.max(1, ...bars.map((b) => b.value));
  return (
    <figure className="space-y-2">
      <ul className={cx('flex gap-[2px] border-b border-stone-200', height)} aria-label={label}>
        {bars.map((b) => (
          <li
            key={b.key}
            className="group relative flex flex-1 flex-col justify-end"
            tabIndex={0}
            aria-label={b.detail}
          >
            <span
              role="tooltip"
              className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 rounded-md bg-stone-900 px-2 py-1 text-xs whitespace-nowrap text-white opacity-0 shadow group-hover:opacity-100 group-focus:opacity-100"
            >
              {b.detail}
            </span>
            <div className="flex h-full flex-col justify-end px-[12%] group-hover:bg-stone-100/70">
              {b.value > 0 ? (
                <div
                  className={cx('min-h-[3px] rounded-t-[4px]', color)}
                  style={{ height: `${(b.value / max) * 100}%` }}
                />
              ) : null}
            </div>
          </li>
        ))}
      </ul>
      <div className="flex gap-[2px]" aria-hidden="true">
        {bars.map((b) => (
          <span key={b.key} className="flex-1 text-center text-[11px] text-stone-500">
            {b.label}
          </span>
        ))}
      </div>
      {table ? (
        <details className="text-sm">
          <summary className="cursor-pointer text-stone-500">Show as table</summary>
          <table className="mt-2 w-full text-left">
            <thead>
              <tr className="text-stone-500">
                <th className="py-1 font-medium">Period</th>
                <th className="py-1 text-right font-medium">{valueHeader}</th>
              </tr>
            </thead>
            <tbody>
              {bars.map((b) => (
                <tr key={b.key} className="border-t border-stone-100">
                  <td className="py-1">{b.label}</td>
                  <td className="tnum py-1 text-right">{b.value.toLocaleString('en-GB')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      ) : null}
    </figure>
  );
}
