---
status: accepted
date: 2027-01-01
---

# Row locks serialise writes per read

## Context and problem statement

Logging a session reads the current sessions, validates the new end position against them and
the book's length, inserts, and may change the read's status. Two concurrent logs (phone and
laptop) or a log racing a length edit could each validate against stale data. How do we keep
writes correct without a global lock?

## Decision drivers

- Correct under concurrency, proven by tests.
- No contention between different readers or different books.
- Simple to reason about.

## Considered options

1. Optimistic concurrency with a version column and retries.
2. `SERIALIZABLE` transactions with retry on serialization failure.
3. Pessimistic row locks: `SELECT … FOR UPDATE` on the read and `FOR SHARE` on its book.

## Decision outcome

Chosen option: **3**. Every state-dependent write (log, delete session, transition, finish-by
date) starts with `SELECT r.id FROM reads r JOIN books b … FOR UPDATE OF r FOR SHARE OF b`.
Editing a book's length takes `FOR UPDATE` on the book, so it waits for in-flight logs and they
wait for it. The partial unique index `reads_one_open_per_book` handles the "read again" race,
and the queue reorder locks the reader's queued reads.

### Consequences

- Good: concurrent writers on one read queue up; readers of other books are unaffected.
- Good: tested — eight simultaneous "+10 pages" logs end at 10…80; a length edit racing a log
  never leaves the book shorter than logged progress; six simultaneous "read again" requests
  create exactly one read.
- Bad: lock waits under heavy concurrency on one read; irrelevant for one person's books.
