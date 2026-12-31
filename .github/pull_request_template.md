## What and why

<!-- What does this change, and what problem does it solve? Link the issue if there is one. -->

## How it was tested

- [ ] `npm run lint && npm run format:check && npm run typecheck`
- [ ] `npm test` (unit, integration against PostgreSQL, components)
- [ ] `npm run build && npm run test:e2e` for UI changes
- [ ] New migration? Added under `prisma/migrations/` and `schema.prisma` updated together

## Checklist

- [ ] Business rules stay in `src/domain` / `src/server/services`, not in route handlers or components
- [ ] Docs updated (`README.md`, `docs/`, `docs/openapi.yaml` via `npm run openapi:export`)
- [ ] `CHANGELOG.md` updated under _Unreleased_
- [ ] Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/)
