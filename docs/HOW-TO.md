# How-to guides

Short recipes for specific jobs. They assume you've read the [README](../README.md).

## Run it locally without Docker

```bash
cp .env.example .env              # adjust DATABASE_URL if needed
createdb dogear && createdb dogear_test   # or use any PostgreSQL 16 you have
npm ci
npm run db:migrate
npm run db:seed                   # optional demo accounts
npm run dev                       # http://localhost:3000
```

## Reset the demo accounts

```bash
npm run db:seed
```

Only `demo@dogear.app` and `sam@dogear.app` are deleted and recreated; other accounts are left
alone. With Docker: `docker compose run --rm migrate`.

## Keep your data when restarting with Docker

Set `SEED_DEMO: 'false'` on the `migrate` service in `docker-compose.yml`. Data lives in the
`db-data` volume; `docker compose down -v` deletes it.

## Deploy behind HTTPS

1. Put a reverse proxy (Caddy, nginx, a platform load balancer) in front of the `web` container.
2. Set `COOKIE_SECURE=true` (or leave `auto` with `NODE_ENV=production`, the image default).
3. Make sure the proxy forwards `Host` (or `X-Forwarded-Host`): writes are only accepted when the
   `Origin` header matches it.
4. Point `DATABASE_URL` at your managed PostgreSQL and run the `migrate` image (or
   `npm run db:migrate`) before each release.

## Add a database migration

See [DATABASE.md → Adding a migration](DATABASE.md#adding-a-migration).

## Change a business rule

Rules live in `src/domain` as pure functions with unit tests next to them in `tests/unit`.
Change the function, update its tests, then run `npm test` so the integration suite checks the
API still behaves.

## Regenerate the OpenAPI file

```bash
npm run openapi:export     # writes docs/openapi.yaml; CI fails if you forget
```

## Regenerate the diagrams

Mermaid CLI isn't a project dependency; install it globally (or use `npx`):

```bash
npm i -g @mermaid-js/mermaid-cli
for f in docs/diagrams/*.mmd; do mmdc -i "$f" -o "${f%.mmd}.svg" -b white -t neutral; done
```

The Markdown pages embed the same Mermaid source, so update both when you change a diagram.

## Run the end-to-end tests

```bash
npm run build
npm run db:seed
npx playwright install chromium        # once
npm run test:e2e                       # desktop + mobile projects
```

To use an installed Chrome instead of Playwright's browser, set
`PLAYWRIGHT_CHROME_PATH=/usr/bin/google-chrome`.
