/**
 * A broken business rule (as opposed to bad input or a missing record). Route handlers turn it
 * into an error response with this code (409 Conflict unless a status is given), so clients can
 * show a specific message.
 */
export type DomainErrorCode =
  | 'INVALID_TRANSITION'
  | 'OPEN_READ_EXISTS'
  | 'READ_CLOSED'
  | 'FUTURE_DATE'
  | 'BEFORE_START'
  | 'BEFORE_LAST_SESSION'
  | 'NOT_AHEAD'
  | 'PAST_END'
  | 'LENGTH_BELOW_PROGRESS'
  | 'FORMAT_HAS_PROGRESS'
  | 'NOTE_PAST_END'
  | 'SHELF_EXISTS'
  | 'QUEUE_MISMATCH'
  | 'RATING_NOT_ALLOWED'
  | 'TARGET_IN_PAST';

export class DomainError extends Error {
  constructor(
    public readonly code: DomainErrorCode,
    message: string,
    public readonly details?: unknown,
    public readonly status = 409,
  ) {
    super(message);
    this.name = 'DomainError';
  }
}
