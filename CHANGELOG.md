# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2027-01-01

### Added

- Email and password accounts with hashed session cookies, sign-in rate limiting and a time zone
  per reader.
- Library of print, e-book and audiobook titles with generated covers, ISBN check-digit
  validation, shelves and notes or quotes by page.
- Read-throughs with a state machine (up next, reading, paused, finished, did not finish,
  reopen) and "read again"; one open read per book enforced by a partial unique index.
- Session logging by page reached or pages read, with minutes, earlier dates and notes; progress
  replayed from sessions so re-reads and backfills never double count; row locks serialise
  concurrent logs.
- Finish-date forecasts from the last 14 days of reading and finish-by targets with pages a day.
- Reorderable up-next queue.
- Yearly goals in books and pages with pace, projection and a month-by-month chart.
- Reading streaks, a Today dashboard and a year-in-reading statistics page.
- REST API under `/api/v1` with an OpenAPI 3.1 description generated from the Zod schemas.
- Demo seed with two readers and about fourteen months of history.
- Unit, integration (PostgreSQL), component and Playwright end-to-end tests.
- Dockerfile, docker-compose, GitHub Actions CI, Dependabot and documentation with C4, DFD, ERD,
  sequence, state and deployment diagrams.

[Unreleased]: https://github.com/HengLovePotato/dogear/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/HengLovePotato/dogear/releases/tag/v0.1.0
