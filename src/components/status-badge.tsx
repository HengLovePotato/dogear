import { STATUS_LABELS, type ReadStatus } from '@/domain/read-status';
import { Badge } from './ui';

const TONES = {
  WANT_TO_READ: 'sky',
  READING: 'ribbon',
  PAUSED: 'amber',
  FINISHED: 'emerald',
  ABANDONED: 'stone',
} as const;

export function StatusBadge({ status }: { status: ReadStatus }) {
  return <Badge tone={TONES[status]}>{STATUS_LABELS[status]}</Badge>;
}
