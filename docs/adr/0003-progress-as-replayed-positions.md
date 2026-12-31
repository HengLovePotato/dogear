---
status: accepted
date: 2027-01-01
---

# Store positions, replay progress

## Context and problem statement

Readers record progress as "I'm on page 212" or "I read 30 pages". They backfill forgotten days,
re-read chapters, log from two devices and delete mistakes. What should a reading session store,
and where does "pages read on Tuesday" come from?

## Decision drivers

- A page is never counted twice and never lost, in any order of logging or deletion.
- Forecasts, goals, streaks and stats all need "units read per day".
- Corrections should fix every later number automatically.

## Considered options

1. Store the **amount** read per session; position = sum of amounts.
2. Store the **end position** per session; derive amounts by replay.
3. Store both, and keep a running position column on the read.

## Decision outcome

Chosen option: **2**. A session stores `end_position`. `src/domain/progress.ts` sorts a read's
sessions by (date, entry time, id) and gives each `units = max(0, end − furthest so far)`.
"I read 30 pages" is turned into an end position from the position _as of that date_. Nothing
derived is stored.

### Consequences

- Good: going back to page 150 after reaching 200 counts 0 new pages; continuing to 230 counts 30.
- Good: a backdated session slots into place; deleting one replays the rest correctly.
- Good: one pure function feeds forecasts, goals, streaks and stats, and is unit-tested.
- Bad: every request replays sessions (cheap at personal scale; see known limitations in
  [ARCHITECTURE.md](../ARCHITECTURE.md)).
- Bad: a backdated "amount" after later sessions can shrink a later session's units; this is the
  honest answer (you can't read the same pages twice for new credit) and is shown in the session
  list.
