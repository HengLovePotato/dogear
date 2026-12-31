'use client';

import { cx } from './ui';

/** Five-star rating as a radio group; clicking the current rating clears it. */
export function RatingInput({
  value,
  onChange,
  name = 'rating',
}: {
  value: number | null;
  onChange: (value: number | null) => void;
  name?: string;
}) {
  return (
    <div role="radiogroup" aria-label="Rating" className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          name={name}
          aria-checked={value === n}
          aria-label={`${n} star${n === 1 ? '' : 's'}`}
          onClick={() => onChange(value === n ? null : n)}
          className={cx(
            'rounded px-0.5 text-2xl leading-none transition-colors',
            value !== null && n <= value ? 'text-amber-500' : 'text-stone-300 hover:text-amber-300',
          )}
        >
          ★
        </button>
      ))}
    </div>
  );
}
