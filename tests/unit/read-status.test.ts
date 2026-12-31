import {
  READ_ACTIONS,
  READ_STATUSES,
  allowedActions,
  isActive,
  isOpen,
  nextStatus,
  statusAfterLog,
  type ReadAction,
  type ReadStatus,
} from '@/domain/read-status';

describe('read state machine', () => {
  const expected: Record<ReadStatus, Partial<Record<ReadAction, ReadStatus>>> = {
    WANT_TO_READ: { start: 'READING' },
    READING: { pause: 'PAUSED', finish: 'FINISHED', abandon: 'ABANDONED' },
    PAUSED: { resume: 'READING', finish: 'FINISHED', abandon: 'ABANDONED' },
    FINISHED: { reopen: 'READING' },
    ABANDONED: { reopen: 'READING' },
  };

  for (const from of READ_STATUSES) {
    for (const action of READ_ACTIONS) {
      const to = expected[from][action] ?? null;
      it(`${from} --${action}--> ${to ?? 'rejected'}`, () => {
        expect(nextStatus(from, action)).toBe(to);
      });
    }
  }

  it('lists the allowed actions per status', () => {
    expect(allowedActions('WANT_TO_READ')).toEqual(['start']);
    expect(allowedActions('READING')).toEqual(['pause', 'finish', 'abandon']);
    expect(allowedActions('PAUSED')).toEqual(['resume', 'finish', 'abandon']);
    expect(allowedActions('FINISHED')).toEqual(['reopen']);
  });

  it('auto-starts and auto-resumes when a session is logged, but not on closed reads', () => {
    expect(statusAfterLog('WANT_TO_READ')).toBe('READING');
    expect(statusAfterLog('PAUSED')).toBe('READING');
    expect(statusAfterLog('READING')).toBe('READING');
    expect(statusAfterLog('FINISHED')).toBeNull();
    expect(statusAfterLog('ABANDONED')).toBeNull();
  });

  it('knows open and active statuses', () => {
    expect(READ_STATUSES.filter(isOpen)).toEqual(['WANT_TO_READ', 'READING', 'PAUSED']);
    expect(READ_STATUSES.filter(isActive)).toEqual(['READING', 'PAUSED']);
  });
});
