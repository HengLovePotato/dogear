import type { GoalPace } from '@/domain/goal';
import { plural } from '@/lib/format';
import { Badge, ProgressBar } from './ui';

const STATE = {
  COMPLETE: { label: 'Goal reached', tone: 'emerald' },
  AHEAD: { label: 'Ahead', tone: 'emerald' },
  ON_PACE: { label: 'On pace', tone: 'sky' },
  BEHIND: { label: 'Behind', tone: 'amber' },
  MISSED: { label: 'Missed', tone: 'rose' },
  NOT_STARTED: { label: 'Not started', tone: 'stone' },
} as const;

export function goalSentence(pace: GoalPace): string {
  const diff = Math.abs(pace.difference);
  switch (pace.state) {
    case 'COMPLETE':
      return pace.finished > pace.targetBooks
        ? `Goal reached, and ${plural(pace.finished - pace.targetBooks, 'book')} beyond it.`
        : 'Goal reached. Everything from here is a bonus.';
    case 'AHEAD':
      return `${diff.toLocaleString('en-GB')} ${diff === 1 ? 'book' : 'books'} ahead of schedule.`;
    case 'BEHIND':
      return `${diff.toLocaleString('en-GB')} ${diff === 1 ? 'book' : 'books'} behind — about ${pace.perWeekNeeded} a week from now catches up.`;
    case 'ON_PACE':
      return 'Right on pace.';
    case 'MISSED':
      return `Finished ${pace.finished} of ${pace.targetBooks}.`;
    default:
      return 'The year hasn’t started yet.';
  }
}

export function GoalSummary({ pace }: { pace: GoalPace }) {
  const s = STATE[pace.state];
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <p className="tnum text-2xl font-semibold text-stone-900">
          {pace.finished}
          <span className="text-base font-normal text-stone-500"> / {pace.targetBooks} books</span>
        </p>
        <Badge tone={s.tone}>{s.label}</Badge>
      </div>
      <ProgressBar
        value={(pace.finished / pace.targetBooks) * 100}
        label={`${pace.finished} of ${pace.targetBooks} books`}
      />
      <p className="text-sm text-stone-600">{goalSentence(pace)}</p>
    </div>
  );
}
