## What changed

<!-- One or two sentences. Link the issue if there is one. -->

## Why

## How it was tested

- [ ] Unit tests added or updated (`pnpm test:unit`)
- [ ] Integration tests added or updated where the CMS is involved (`pnpm test:int`)
- [ ] End-to-end test added or updated for any visible change (`pnpm test:e2e`)
- [ ] New feature? Behind a flag, off by default, tested on and off ([docs/feature-flags.md](../docs/feature-flags.md))
- [ ] Schema changed? Migration added with `pnpm payload migrate:create` and `pnpm generate:types` run

## Review

- [ ] Agent review has run and every "must fix" is resolved
- [ ] For release PRs (`develop` → `master`): checked on dev.cirquewhis.com

## Rollback note

<!-- Anything special needed to back this out, e.g. a migration that drops data. "Revert is safe" is fine. -->
