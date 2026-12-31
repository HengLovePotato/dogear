import { MONTH_NAMES } from '@/lib/format';

/**
 * Cumulative books finished at each month end against the even-pace target line. Two marks: the
 * reader's line (ribbon) and a neutral dashed reference, both labelled directly.
 */
export function GoalChart({
  cumulative,
  target,
}: {
  cumulative: Array<number | null>;
  target: number;
}) {
  const W = 640;
  const H = 240;
  const pad = { l: 36, r: 72, t: 16, b: 28 };
  const max = Math.max(target, ...cumulative.map((c) => c ?? 0), 1);
  const x = (month: number) => pad.l + (month / 12) * (W - pad.l - pad.r);
  const y = (v: number) => H - pad.b - (v / max) * (H - pad.t - pad.b);
  const points = cumulative
    .map((c, i) => (c === null ? null : { m: i + 1, v: c }))
    .filter((p): p is { m: number; v: number } => p !== null);
  const line = [{ m: 0, v: 0 }, ...points].map((p) => `${x(p.m)},${y(p.v)}`).join(' ');
  const ticks = Array.from(new Set([0, Math.round(max / 2), max]));
  const last = points.at(-1);

  return (
    <figure>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        role="img"
        aria-label={`Books finished by month against a target of ${target}`}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="#e7e5e4" strokeWidth="1" />
            <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#78716c">
              {t}
            </text>
          </g>
        ))}
        {MONTH_NAMES.map((name, i) => (
          <text key={name} x={x(i + 1)} y={H - 8} textAnchor="middle" fontSize="11" fill="#78716c">
            {name.slice(0, 1)}
          </text>
        ))}
        <line
          x1={x(0)}
          y1={y(0)}
          x2={x(12)}
          y2={y(target)}
          stroke="#a8a29e"
          strokeWidth="2"
          strokeDasharray="5 5"
        />
        <text x={x(12) + 6} y={y(target) + 4} fontSize="12" fill="#57534e">
          Target {target}
        </text>
        {points.length ? (
          <polyline
            points={line}
            fill="none"
            stroke="#9e2f4a"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        ) : null}
        {points.map((p) => (
          <g key={p.m} className="group">
            <circle cx={x(p.m)} cy={y(p.v)} r="12" fill="transparent" />
            <circle cx={x(p.m)} cy={y(p.v)} r="4.5" fill="#9e2f4a" stroke="#fff" strokeWidth="2" />
            <title>{`End of ${MONTH_NAMES[p.m - 1]}: ${p.v} ${p.v === 1 ? 'book' : 'books'}`}</title>
            <text
              x={x(p.m)}
              y={y(p.v) - 12}
              textAnchor="middle"
              fontSize="11"
              fill="#1c1917"
              className="opacity-0 group-hover:opacity-100"
            >
              {p.v}
            </text>
          </g>
        ))}
        {last ? (
          <text
            x={last.m >= 11 ? x(last.m) - 8 : x(last.m) + 8}
            y={last.m >= 11 ? y(last.v) - 10 : y(last.v) + 18}
            textAnchor={last.m >= 11 ? 'end' : 'start'}
            fontSize="12"
            fill="#1c1917"
            fontWeight="600"
          >
            You: {last.v}
          </text>
        ) : null}
      </svg>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-stone-500">Show as table</summary>
        <table className="mt-2 w-full text-left">
          <thead>
            <tr className="text-stone-500">
              <th className="py-1 font-medium">Month end</th>
              <th className="py-1 text-right font-medium">Books so far</th>
              <th className="py-1 text-right font-medium">Even pace</th>
            </tr>
          </thead>
          <tbody>
            {cumulative.map((c, i) => (
              <tr key={MONTH_NAMES[i]} className="border-t border-stone-100">
                <td className="py-1">{MONTH_NAMES[i]}</td>
                <td className="tnum py-1 text-right">{c ?? '—'}</td>
                <td className="tnum py-1 text-right">
                  {Math.round(((i + 1) / 12) * target * 10) / 10}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
