# Working on Cirque

This repo is the Cirque Whistler website and its CMS. Everything here applies to people and to
coding agents.

## Branching: GitHub Flow

- `master` is production. Whatever is on `master` is live, and nobody pushes to it directly.
- Every change starts from an up-to-date `master` on a short-lived branch:
  `feat/<short-name>`, `fix/<short-name>`, `chore/<short-name>`, `docs/<short-name>`.
- Keep commits small, one logical change each, with a clear message
  (`feat(events): add lineup to event page`). Agents may commit and push to their own branch
  without asking.
- Open a pull request into `master` early. Draft PRs are fine while work is in progress.
- Squash-merge, then delete the branch.

## Tests are required

Every new feature or change ships with tests:

| Kind | Where | Run | Use it for |
| --- | --- | --- | --- |
| Unit | `tests/unit/**/*.test.ts(x)` | `pnpm test:unit` | Pure functions and components |
| Integration | `tests/int/**/*.int.spec.ts` | `pnpm test:int` | Payload collections, access rules, hooks |
| End-to-end | `tests/e2e/**/*.e2e.spec.ts` | `pnpm test:e2e` | Anything a visitor or editor can see or click |

CI runs all three, plus lint and typecheck, on every PR and on every push to `master`
(`.github/workflows/ci.yml`). Integration and e2e tests in CI use Postgres and a production
build, like the live site.

If you change a collection or field, add a migration:
`DATABASE_URL=postgres://... pnpm payload migrate:create <name>` and commit `src/migrations`.

## Review and approval

A PR can merge only when all of these are true:

1. **CI is green.** Lint, typecheck, unit, integration and e2e all pass.
2. **A second agent has reviewed it.** The `Agent review` workflow (`.github/workflows/review.yml`)
   reviews every PR and leaves comments marked `must fix:`, `should fix:` or `nit:`.
   The coding agent that opened the PR must address every `must fix` (push a fix, or reply
   explaining why not) and should handle `should fix` items. The review runs again on each push.
   The `review` check only goes green when the review actually ran and its summary says
   "No blocking issues". It needs an `ANTHROPIC_API_KEY` (or `CLAUDE_CODE_OAUTH_TOKEN`)
   repository secret: Settings → Secrets and variables → Actions → New repository secret.
   If the workflow can't run, the coding agent runs the same review with a separate agent and
   posts the findings on the PR as a comment, with each item's status.
3. **A Cirque owner approves.** Check the preview deployment, then approve. Because agents push
   with the owner's GitHub account, GitHub does not allow that same account to formally
   approve the PR, so the owner approves by merging it.

### Reviewer checklist

- Does it do what the PR says, with no unrelated changes?
- Are dates shown in Whistler time (America/Vancouver)?
- Do drafts and signups stay private? (`access` rules on collections)
- Are forms validated on the server?
- Are there tests at the right level, and do they fail without the change?
- Schema change → migration included?
- Works on mobile and with a keyboard?

### Branch protection

Settings → Rules → Rulesets → new branch ruleset for `master`:

- Restrict deletions and block force pushes
- Require a pull request before merging (1 approval once a second human reviewer exists;
  0 while the owner is the only reviewer)
- Require status checks: `Lint and typecheck`, `Unit tests`, `Integration tests (Postgres)`,
  `End-to-end tests (production build)`, `review`
- Require branches to be up to date before merging

GitHub only enforces rulesets on private repos on a paid plan (GitHub Pro, Team or
Enterprise). On the free plan the rules above are the agreed process but are not enforced.

## Deploying

Merging to `master` deploys to production automatically. Database migrations run before the new
version goes live. Every PR also gets a preview deployment.
See [docs/deploy.md](docs/deploy.md) for the host and its settings.

## Backing out a bad release

1. **Roll back right away (seconds).** In the host's dashboard, promote the previous production
   deployment. The site goes back to the last good version straight away. See
   [docs/deploy.md](docs/deploy.md#rollback).
2. **Fix `master` (minutes).** On the merged PR, click **Revert**. This opens a revert PR, which
   goes through CI and review like any change. Merging it deploys a clean `master` again.
3. **Database changes.** Migrations have a `down` step. If the bad release included a migration
   that must be undone, run `pnpm payload migrate:down` against production *before* promoting
   the old deployment. Never undo a migration that would drop content editors have since added
   without taking a backup first.

## Local setup

See [README.md](README.md).
