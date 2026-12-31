# REST API

Base path `/api/v1`. JSON in and out. The full machine-readable description is
[openapi.yaml](openapi.yaml) (OpenAPI 3.1), generated from the same Zod schemas the handlers
validate with (`npm run openapi:export`; CI fails if it is stale). A running app also serves it at
`/api/v1/openapi.json`.

## Authentication

`POST /auth/register` or `POST /auth/login` sets an HttpOnly cookie `dogear_session`. Send it
with every other request. Writes (`POST`, `PUT`, `PATCH`, `DELETE`) with an `Origin` header for a
different host are rejected with 403.

```bash
curl -c jar -H 'content-type: application/json' \
  -d '{"email":"demo@dogear.app","password":"dogear-demo"}' \
  http://localhost:3000/api/v1/auth/login
curl -b jar http://localhost:3000/api/v1/today
```

## Errors

```json
{
  "error": {
    "code": "NOT_AHEAD",
    "message": "You were already at page 212 by then",
    "details": { "position": 212 }
  }
}
```

| Status | Codes                                                                                                                                                                       | Meaning                                             |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| 400    | `BAD_REQUEST`                                                                                                                                                               | Body isn't valid JSON                               |
| 401    | `UNAUTHENTICATED`, `INVALID_CREDENTIALS`                                                                                                                                    | No/expired session, or wrong password               |
| 403    | `FORBIDDEN`                                                                                                                                                                 | Cross-site write                                    |
| 404    | `NOT_FOUND`                                                                                                                                                                 | Missing, or belongs to someone else                 |
| 409    | `INVALID_TRANSITION`, `OPEN_READ_EXISTS`, `READ_CLOSED`, `LENGTH_BELOW_PROGRESS`, `FORMAT_HAS_PROGRESS`, `SHELF_EXISTS`, `QUEUE_MISMATCH`, `RATING_NOT_ALLOWED`, `CONFLICT` | A business rule or the current state forbids it     |
| 415    | `UNSUPPORTED_MEDIA_TYPE`                                                                                                                                                    | Body isn't `application/json`                       |
| 422    | `VALIDATION_FAILED` (with `details.fieldErrors`), `FUTURE_DATE`, `BEFORE_START`, `BEFORE_LAST_SESSION`, `NOT_AHEAD`, `PAST_END`, `NOTE_PAST_END`, `TARGET_IN_PAST`          | Input is invalid, or a date/position rule is broken |
| 429    | `RATE_LIMITED`                                                                                                                                                              | Too many failed sign-ins                            |

## Endpoints

| Method             | Path                             | Purpose                                                                                               |
| ------------------ | -------------------------------- | ----------------------------------------------------------------------------------------------------- |
| POST               | `/auth/register`                 | Create an account (name, email, password ≥ 10, optional time zone) and sign in                        |
| POST               | `/auth/login` · `/auth/logout`   | Sign in / out                                                                                         |
| GET, PATCH         | `/me`                            | The signed-in reader; change name or time zone                                                        |
| GET                | `/books?status=&shelf=&q=&sort=` | Library with each book's current (or latest) read                                                     |
| POST               | `/books`                         | Add a book; `status` = `WANT_TO_READ` (default), `READING`, `FINISHED` (needs `finishedOn`) or `NONE` |
| GET, PATCH, DELETE | `/books/{bookId}`                | Book with reads, progress, forecast, sessions, notes                                                  |
| POST               | `/books/{bookId}/reads`          | New read-through ("read again") or back to the queue                                                  |
| PUT                | `/books/{bookId}/shelves`        | Replace the book's shelves                                                                            |
| GET, POST          | `/books/{bookId}/notes`          | Notes and quotes                                                                                      |
| PATCH, DELETE      | `/notes/{noteId}`                | Edit or delete a note                                                                                 |
| GET                | `/reads?status=READING,PAUSED`   | Reads by status with forecasts                                                                        |
| GET, PATCH, DELETE | `/reads/{readId}`                | Read detail; set `targetDate`; rate/review finished reads                                             |
| POST               | `/reads/{readId}/transitions`    | `start`, `pause`, `resume`, `finish`, `abandon`, `reopen`                                             |
| GET, POST          | `/reads/{readId}/sessions`       | List or log sessions                                                                                  |
| DELETE             | `/reading-sessions/{sessionId}`  | Delete a session; returns the replayed read                                                           |
| GET, PUT           | `/queue`                         | Up-next queue; reorder by sending every queued read id                                                |
| GET, POST          | `/shelves`                       | Shelves with counts                                                                                   |
| PATCH, DELETE      | `/shelves/{shelfId}`             | Rename or delete (books stay)                                                                         |
| GET, PUT, DELETE   | `/goals/{year}`                  | Goal report with pace and cumulative months                                                           |
| GET                | `/today`                         | Dashboard: reading, up next, streak, last 7 days, goal                                                |
| GET                | `/stats?year=`                   | Year in reading                                                                                       |
| GET                | `/health`                        | Liveness + database check                                                                             |

## Examples

Log a session two ways:

```http
POST /api/v1/reads/5b0c…/sessions
{ "endPosition": 212, "minutes": 35 }          // "I'm on page 212"

POST /api/v1/reads/5b0c…/sessions
{ "amount": 30, "date": "2027-01-14", "note": "On the train" }   // "I read 30 pages" yesterday
```

Response (201):

```json
{
  "session": { "id": "…", "date": "2027-01-15", "startPosition": 182, "endPosition": 212, "units": 30, "minutes": 35, "note": "" },
  "read": { "status": "READING", "position": 212, "percent": 66.2, "forecast": { "pacePerDay": 18.6, "forecastDate": "2027-01-21", "target": null }, "sessions": [ … ] },
  "reachedEnd": false
}
```

Finish, rating it and counting any unlogged pages on the finish date:

```http
POST /api/v1/reads/5b0c…/transitions
{ "action": "finish", "date": "2027-01-20", "rating": 5, "review": "Loved it", "logRemaining": true }
```

Positions for audiobooks are minutes (`"endPosition": 205` = 3 h 25 min). The UI also accepts
`3:25`.
