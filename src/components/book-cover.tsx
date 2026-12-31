import type { CoverColor } from '@/generated/prisma/enums';
import { cx } from './ui';

const COVER_BG: Record<CoverColor, string> = {
  CLARET: 'bg-cover-claret',
  FOREST: 'bg-cover-forest',
  NAVY: 'bg-cover-navy',
  OCHRE: 'bg-cover-ochre',
  PLUM: 'bg-cover-plum',
  SLATE: 'bg-cover-slate',
  TEAL: 'bg-cover-teal',
};

export const COVER_SWATCH = COVER_BG;

const SIZES = {
  sm: 'w-10 h-14 p-1 text-[6px]',
  md: 'w-16 h-24 p-1.5 text-[9px]',
  lg: 'w-28 h-40 p-2.5 text-sm',
};

/**
 * A generated cover: the book's colour, a spine shadow, title and author in serif. No cover images
 * are fetched, so the app works offline and never hot-links someone else's artwork.
 */
export function BookCover({
  title,
  author,
  color,
  size = 'md',
  className,
}: {
  title: string;
  author: string;
  color: CoverColor | string;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  // Shrink the title when its longest word wouldn't fit the cover's width at the base size.
  const longest = Math.max(1, ...title.split(/\s+/).map((w) => w.length));
  const titleScale = Math.max(0.6, Math.min(1, 9 / longest));
  return (
    <div
      aria-hidden="true"
      className={cx(
        'relative flex shrink-0 flex-col justify-between overflow-hidden rounded-l-sm rounded-r-md font-serif text-white shadow-md',
        COVER_BG[color as CoverColor] ?? 'bg-cover-navy',
        SIZES[size],
        className,
      )}
    >
      <span className="absolute inset-y-0 left-0 w-[8%] bg-black/25" />
      <span className="absolute inset-y-0 left-[8%] w-px bg-white/20" />
      <span
        className="relative line-clamp-4 pl-[10%] leading-tight font-semibold [overflow-wrap:anywhere]"
        style={titleScale < 1 ? { fontSize: `${titleScale}em` } : undefined}
      >
        {title}
      </span>
      {size !== 'sm' ? (
        <span className="relative line-clamp-2 pl-[10%] leading-tight opacity-80">{author}</span>
      ) : null}
    </div>
  );
}
