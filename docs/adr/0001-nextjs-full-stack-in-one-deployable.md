---
status: accepted
date: 2027-01-01
---

# Next.js full stack in one deployable

## Context and problem statement

Dogear needs several screens, a REST API that a future mobile client could use, and a database.
It is a personal tool, usually self-hosted by one person. How many deployable pieces should it
have?

## Decision drivers

- One command to run, one process to keep alive.
- A real, documented REST API rather than only page-private calls.
- Type safety from the database to the form without a separate client package.

## Considered options

1. Next.js (App Router) serving pages **and** `/api/v1` route handlers, one process.
2. React SPA (Vite) + separate API server (NestJS or Fastify).
3. Next.js with server actions only, no public API.

## Decision outcome

Chosen option: **1**. Pages are server components that call the service layer directly; client
components call the same services through `/api/v1`. The API is described in OpenAPI 3.1 and
covered by integration tests that invoke the route handlers with real `Request` objects.

### Consequences

- Good: one Docker image, one health check, shared Zod schemas and types end to end.
- Good: the REST API exists and is tested, so another client can be added later.
- Bad: the web UI and API scale together; fine at this size.
- Bad: server components bypass HTTP, so authorisation must live in the services (it does: every
  service function takes the user and scopes by `user_id`), not only in route wrappers.

## More information

The compose file therefore has `db`, a one-shot `migrate` service and `web`, where `web` is both
the frontend and the API.
