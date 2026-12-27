# Working on the Cirque website

This repo is the Cirque Whistler website and its CMS. Everything here applies to people and to
coding agents.

## Branching

```
feature/*  ──PR──▶  develop  ──auto deploy──▶  dev site
                       │
                  release PR
                       ▼
                    master   ──auto deploy──▶  production
```

- `master` is production and `develop` is the dev site. Nobody pushes to either directly.
- Every change starts from an up-to-date `develop` on a short-lived branch:
  `feature/<short-name>`, `fix/<short-name>`, `chore/<short-name>`, `docs/<short-name>`.
- Keep commits small, one logical change each, with a clear message
  (`feat(events): add lineup to event page`). Agents may commit and push to their own branch
  without asking.
- Open a pull request into `develop`. Draft PRs are fine while work is in progress.
  Squash-merge, then delete the branch.
- **Releasing:** open a PR from `develop` into `master` titled `Release: <date>`, listing what's
  in it. Use a merge commit (not squash) so the two branches stay in step.
- **Urgent fixes:** branch `hotfix/<name>` from `master`, PR into `master`, then open a PR from
  `master` into `develop` so the fix isn't lost.

## Tests are required

Every new feature or change ships with tests:

| Kind | Where | Run | Use it for |
| --- | --- | --- | --- |
| Unit | `tests/unit/**/*.test.ts(x)` | `pnpm test:unit` | Pure functions and components |
| Integration | `tests/int/**/*.int.spec.ts` | `pnpm test:int` | Payload collections, access rules, hooks |
| End-to-end | `tests/e2e/**/*.e2e.spec.ts` | `pnpm test:e2e` | Anything a visitor or editor can see or click |
| Checkout | `tests/e2e/square/**/*.e2e.spec.ts` | `pnpm test:e2e:square` | Buying, paying and refunding, start to finish |

Every CI run's page on GitHub (Actions → pick a run) shows how many tests ran, how much of the code they
reach, and any that only passed on a retry. `pnpm test:coverage` runs the unit and integration tests and shows which lines they reach (open
`coverage/index.html`). E2E tests aren't counted. A high number doesn't prove a test is any good, so
when a check matters (money, tickets, who can see what), break it on purpose and make sure a test fails.

A pretend service in a test must answer the way the real one would. For Square, use
`tests/helpers/squareTotals.ts`, which adds up the order the way Square does.

The checkout tests run the site's real Square code against a stand-in Square (`tests/helpers/standIn`): card form,
payments, refunds, signed webhooks and an outbox for emails. No real Square and no money are involved. `STAND_IN_URL`
points the site at it, and only works on localhost with `ALLOW_FAKE_PAYMENTS=1`; anywhere else it switches sales off.
They use ports 3100 (the site) and 4010 (the stand-in). Locally they reuse whatever is already running there, so restart it after a change.

CI runs all of these, plus lint and typecheck, on every PR (`.github/workflows/ci.yml`).
Integration tests use a local copy of D1. E2E tests build the real Worker and run it in workerd,
Cloudflare's runtime, so they test what gets deployed.

E2E tests wipe the logins in the database they use, so they refuse to run unless
`CLOUDFLARE_ENV=test` is set. To run them on your machine, follow the steps of the `e2e` job in
`ci.yml` with the same environment variables.

Two more checks run on the real sites, after each deploy and every night: see [docs/live-checks.md](docs/live-checks.md).

If you change a collection or field, add a migration with `pnpm payload migrate:create <name>`,
run `pnpm generate:types`, and commit both. CI fails if either is missing.

## New features go behind a flag

Every new feature starts switched off, and a super admin turns it on in the admin under
**People → Features**. Test it both on and off. Fixes and small changes to live features don't need
a flag. See [docs/feature-flags.md](docs/feature-flags.md).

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
3. **An owner of the Cirque approves.** Check the change on the dev site after it lands on `develop`; approve releases into `master` after checking the dev site. Because agents push
   with the owner's GitHub account, GitHub does not allow that same account to formally
   approve the PR, so the owner approves by merging it.

### Reviewer checklist

- Does it do what the PR says, with no unrelated changes?
- Are dates shown in Whistler time (America/Vancouver)?
- Do drafts and signups stay private? (`access` rules on collections)
- Are forms validated on the server?
- Are there tests at the right level, and do they fail without the change?
- Schema change → migration included?
- New feature → behind a feature flag, on every path to it (page, endpoint, email, menu)?
- Collects, stores or shares something new about people? Update the privacy text ([docs/legal-pages.md](docs/legal-pages.md))
- Works on mobile and with a keyboard?

### Branch protection

Settings → Rules → Rulesets → new branch ruleset for `master` and `develop`:

- Restrict deletions and block force pushes
- Require a pull request before merging (1 approval once a second human reviewer exists;
  0 while the owner is the only reviewer)
- Require status checks: `Lint and typecheck`, `Unit tests`, `Integration tests (D1)`,
  `End-to-end tests (Workers runtime)`, `review`
- Require branches to be up to date before merging

GitHub only enforces rulesets on private repos on a paid plan (GitHub Pro, Team or
Enterprise). On the free plan the rules above are the agreed process but are not enforced.

## Deploying

Merging into `develop` deploys the dev site; merging into `master` deploys production. Tests and
database migrations run first. See [docs/deploy.md](docs/deploy.md).

## Backing out a bad release

1. **Roll back right away (seconds).** GitHub → Actions → **Rollback** → Run workflow, or
   Cloudflare → the Worker → Deployments → Rollback. See [docs/deploy.md](docs/deploy.md#rollback).
2. **Fix `master` (minutes).** On the merged PR, click **Revert**. This opens a revert PR, which
   goes through CI and review like any change. Merging it deploys a clean `master` again.
3. **Database changes.** Rollback swaps code, not data. If a release changed data, restore D1
   with Time Travel as described in [docs/deploy.md](docs/deploy.md#rollback).

## Local setup

See [README.md](README.md).
