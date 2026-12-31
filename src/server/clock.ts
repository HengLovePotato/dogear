/**
 * The one place the server asks what time it is. Integration tests pin it with `setClock` so
 * "today", forecasts, goals and streaks are deterministic; production never calls `setClock`.
 */
let pinned: Date | undefined;

export function now(): Date {
  return pinned ? new Date(pinned) : new Date();
}

export function setClock(at: Date | string | undefined): void {
  pinned = at === undefined ? undefined : new Date(at);
}
