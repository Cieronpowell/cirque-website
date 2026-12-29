# Deploying the Cirque website

The site runs on **Cloudflare Workers** (Workers Paid plan, about US$5/month) using
[OpenNext](https://opennext.js.org/cloudflare). Content is stored in **D1** (Cloudflare's SQLite
database) and uploaded images in **R2**.

| Site | Branch | Worker | Database | Image bucket |
| --- | --- | --- | --- | --- |
| Production | `master` | `cirque-website` | `cirque` | `cirque-media` |
| Dev | `develop` | `cirque-website-dev` | `cirque-dev` | `cirque-media-dev` |
| Tests (local only) | any | `cirque-website-test` | `cirque-test` | `cirque-media-test` |

## How a deploy works

Every push to `develop` or `master` runs `.github/workflows/deploy.yml`:

1. The full CI suite runs: lint, typecheck, unit, integration and e2e tests. If anything fails,
   nothing is deployed.
2. `scripts/cloudflare/target.mjs` picks the site from the branch (`master` → production,
   `develop` → dev). No other branch can deploy.
3. `scripts/cloudflare/secrets.mjs` collects the Worker's secrets from the GitHub secrets ending in
   `_PRODUCTION` or `_DEV`. A missing required secret stops the deploy. Production never falls
   back to dev values.
4. `scripts/cloudflare/prepare.mjs` creates the site's D1 database and R2 bucket (in western North
   America) and its [backup bucket](backups.md) (in the east) if they don't exist yet, and points `wrangler.jsonc` at the right database.
5. Database migrations in `src/migrations` are applied (`pnpm run deploy:database`).
6. The Worker is built and deployed together with its secrets (`pnpm run deploy:app`), so
   each release is exactly one Cloudflare version. Its custom domains are attached automatically.

The run's summary page says what was deployed and how to undo it.

## One-time setup

### Cloudflare

1. **Workers Paid:** Cloudflare dashboard → Workers & Pages → Plans → upgrade to Workers Paid.
   This is needed because the app is bigger than the free plan's 3 MB limit.
2. **R2:** R2 Object Storage → Purchase R2 Plan (free up to 10 GB). Without this the deploy
   fails with "Please enable R2 through the Cloudflare Dashboard [code: 10042]".
3. **Account ID:** Workers & Pages → Overview. Copy the Account ID from the right-hand side.
4. **API token:** My Profile → API Tokens → Create Token → *Edit Cloudflare Workers* template.
   Then **Add more permissions**: Account → *D1* → Edit, Account → *Workers R2 Storage* →
   Edit, and Zone → *DNS* → Edit. Set Account Resources to your account and Zone Resources to
   *Specific zone → cirquewhis.com*, then create it.

### GitHub repository secrets

Settings → Secrets and variables → Actions → New repository secret:

| Name | Value |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | The token from step 4 |
| `CLOUDFLARE_ACCOUNT_ID` | The account ID from step 3 |
| `PAYLOAD_SECRET_DEV` | A long random string (e.g. from a password manager) |
| `PAYLOAD_SECRET_PRODUCTION` | A *different* long random string |
| `CLAUDE_CODE_OAUTH_TOKEN` | For the agent review (see CONTRIBUTING.md) |

Changing a `PAYLOAD_SECRET_*` logs everyone out of the admin on that site and breaks the unsubscribe links in newsletters already sent. To give the Worker
another secret, add it to `WORKER_SECRETS` in `scripts/cloudflare/config.mjs` and create
`<NAME>_DEV` and `<NAME>_PRODUCTION` repository secrets.

After each deploy, a browser opens the main pages. If one is broken, the run fails and says how to
roll back. See [live-checks.md](live-checks.md).

### Domains

`cirquewhis.com` is already on Cloudflare, so there's nothing to switch over. The deploy attaches
`dev.cirquewhis.com`, `cirquewhis.com` and `www.cirquewhis.com` to the Workers by itself. If one
of those names already has an **A, AAAA or CNAME record** (an old website, a parking page), the
deploy can't attach it: delete that record first in DNS → Records. MX and other email records
aren't affected.

### Before the first deploy of each site: lock down the admin

Until the first user exists, anyone who opens `/admin` can create the admin account.

- **Dev:** create the Cloudflare Access application for `dev.cirquewhis.com` *before* the first
  push to `develop` (Zero Trust → Access → Applications → Add → Self-hosted, policy: allow your
  team's emails). Then only your team can reach it, and you create the first user there.
- **Production:** right after the first production deploy, open `https://cirquewhis.com/admin`
  and create the admin straight away, or add a temporary Access application for
  `cirquewhis.com/admin` until you have.

## Rollback

**1. Put the last good version back (seconds).** Either:
- GitHub → Actions → **Rollback** → Run workflow. Pick the site, leave the version empty for
  "the previous one", and give a reason. Or:
- Cloudflare dashboard → Workers & Pages → the Worker → Deployments → pick a version →
  **Rollback**.

**2. Fix the branch.** On GitHub open the PR that caused the problem and click **Revert**. Merge
the revert PR. The branch then matches what's live again, and the next deploy won't bring the bug
back.

**3. Database changes.** A rollback swaps the code only, not the database. Migrations here only
add tables and columns, so older code keeps working. If a release did change or remove data,
restore the database to just before the deploy with D1 Time Travel. Run this from a folder
*outside* the repo, so Wrangler looks the database up by name:

```bash
npx wrangler login
npx wrangler d1 time-travel restore cirque --timestamp=<ISO time before the deploy>
# dev site: cirque-dev
```

D1 keeps 30 days of history on Workers Paid. For anything older, restore one of the site's own
backups: see [backups.md](backups.md).

## Running against the real databases from your computer

`pnpm exec wrangler login` once, then point your checkout at the real database (this edits
`wrangler.jsonc` locally; don't commit it unless you mean to record the real ids):

```bash
CLOUDFLARE_ENV=dev node scripts/cloudflare/prepare.mjs
# Seed the dev site with sample content (needs a strong admin password)
NODE_ENV=production CLOUDFLARE_ENV=dev SEED_ADMIN_PASSWORD='...' pnpm seed
# A full sample season (DJs, events, galleries, ticket sales, accounting). --reset / --remove too.
NODE_ENV=production CLOUDFLARE_ENV=dev pnpm seed:sample
```

Easier: GitHub → Actions → **Seed dev site** → Run workflow (branch `develop`) and pick add,
reset or remove. It uses the repository secrets, so nothing needs installing. `seed:sample`
refuses to run against production. If a run fails half way, run it again with **reset**.
Removing samples also clears the homepage hero image if it is one of the sample photos.
