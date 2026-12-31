# Security policy

## Supported versions

| Version | Supported |
| ------- | --------- |
| 0.1.x   | Yes       |

## Reporting a vulnerability

Please **don't** open a public issue. Use GitHub's private vulnerability reporting
(**Security → Report a vulnerability** on the repository). Include what you found, how to
reproduce it and the impact you expect. You'll get an acknowledgement within a few days and we'll
agree on a disclosure date once a fix is ready.

## How Dogear protects data

- Passwords hashed with scrypt (N = 2¹⁷, r = 8, p = 1, per-hash salt).
- Session cookies are random 256-bit tokens; only their SHA-256 is stored. Cookies are HttpOnly,
  SameSite=Lax and Secure in production.
- State-changing requests with a foreign `Origin` are rejected.
- Failed sign-ins are rate-limited per email and IP; unknown emails take the same time to reject.
- Every query is scoped to the signed-in reader; composite foreign keys stop cross-account links
  in the database.
- Security headers: `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`,
  `Permissions-Policy`.
- No third-party requests: covers are generated locally.

## Known gaps

There is no password reset, email verification or two-factor authentication yet, and the sign-in
rate limiter is per process. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#known-limitations).
