/**
 * The read-through state machine.
 *
 *   WANT_TO_READ ──start──▶ READING ◀──resume── PAUSED
 *                            │  └──pause──────────▲
 *                            ├──finish──▶ FINISHED ──reopen──▶ READING
 *                            └──abandon─▶ ABANDONED ─reopen──▶ READING
 *
 * finish and abandon also work from PAUSED. Logging a session on a WANT_TO_READ read starts it, and
 * on a PAUSED read resumes it. "Read again" is a new read, not a transition, and is only possible
 * while the book has no other open read.
 */
export const READ_STATUSES = [
  'WANT_TO_READ',
  'READING',
  'PAUSED',
  'FINISHED',
  'ABANDONED',
] as const;
export type ReadStatus = (typeof READ_STATUSES)[number];

export const READ_ACTIONS = ['start', 'pause', 'resume', 'finish', 'abandon', 'reopen'] as const;
export type ReadAction = (typeof READ_ACTIONS)[number];

const TRANSITIONS: Record<ReadAction, { from: readonly ReadStatus[]; to: ReadStatus }> = {
  start: { from: ['WANT_TO_READ'], to: 'READING' },
  pause: { from: ['READING'], to: 'PAUSED' },
  resume: { from: ['PAUSED'], to: 'READING' },
  finish: { from: ['READING', 'PAUSED'], to: 'FINISHED' },
  abandon: { from: ['READING', 'PAUSED'], to: 'ABANDONED' },
  reopen: { from: ['FINISHED', 'ABANDONED'], to: 'READING' },
};

export const OPEN_STATUSES: readonly ReadStatus[] = ['WANT_TO_READ', 'READING', 'PAUSED'];
export const isOpen = (status: ReadStatus) => OPEN_STATUSES.includes(status);
export const isActive = (status: ReadStatus) => status === 'READING' || status === 'PAUSED';

/** The status an action leads to, or null when it isn't allowed from `from`. */
export function nextStatus(from: ReadStatus, action: ReadAction): ReadStatus | null {
  const t = TRANSITIONS[action];
  return t.from.includes(from) ? t.to : null;
}

export function allowedActions(from: ReadStatus): ReadAction[] {
  return READ_ACTIONS.filter((a) => nextStatus(from, a) !== null);
}

/** The status a session log leaves the read in (it auto-starts or auto-resumes). */
export function statusAfterLog(from: ReadStatus): ReadStatus | null {
  if (from === 'WANT_TO_READ' || from === 'PAUSED' || from === 'READING') return 'READING';
  return null;
}

export const STATUS_LABELS: Record<ReadStatus, string> = {
  WANT_TO_READ: 'Want to read',
  READING: 'Reading',
  PAUSED: 'Paused',
  FINISHED: 'Finished',
  ABANDONED: 'Did not finish',
};
