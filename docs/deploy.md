# Deploying Cirque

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
2. `scripts/cloudflare/prepare.mjs` creates the site's D1 database and R2 bucket if they don't
   exist yet, and points `wrangler.jsonc` at the right database.
3. Database migrations in `src/migrations` are applied (`pnpm run deploy:database`).
4. The Worker is built and deployed (`pnpm run deploy:app`), and the Payload secret is set.

The run's summary page says what was deployed and how to undo it.

## One-time setup

### Cloudflare

1. **Workers Paid:** Cloudflare dashboard → Workers & Pages → Plans → upgrade to Workers Paid.
   This is needed because the app is bigger than the free plan's 3 MB limit.
2. **Account ID:** Workers & Pages → Overview. Copy the Account ID from the right-hand side.
3. **API token:** My Profile → API Tokens → Create Token → *Edit Cloudflare Workers* template.
   Then **Add more permissions**: Account → *D1* → Edit, and Account → *Workers R2 Storage* →
   Edit. Limit it to your account and create it.

### GitHub repository secrets

Settings → Secrets and variables → Actions → New repository secret:

| Name | Value |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | The token from step 3 |
| `CLOUDFLARE_ACCOUNT_ID` | The account ID from step 2 |
| `PAYLOAD_SECRET_DEV` | A long random string (e.g. from a password manager) |
| `PAYLOAD_SECRET_PRODUCTION` | A *different* long random string |
| `CLAUDE_CODE_OAUTH_TOKEN` | For the agent review (see CONTRIBUTING.md) |

Changing a `PAYLOAD_SECRET_*` logs everyone out of the admin on that site.

### Domains

Workers & Pages → `cirque-website` → Settings → Domains & Routes → Add → Custom domain.
Use your main domain for production and `dev.` for `cirque-website-dev`.
Protect the dev site with **Cloudflare Access** (Zero Trust → Access → Applications → Add →
Self-hosted, domain `dev.<your domain>`, policy: allow your team's emails). It's free for up to
50 users.

### First admin account

Right after the first deploy, open `/admin` on each site and create the first user straight away.
Until a user exists, whoever opens `/admin` first can create the admin.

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
restore the database to just before the deploy with D1 Time Travel:

```bash
pnpm exec wrangler d1 time-travel restore cirque --timestamp=<ISO time before the deploy>
# dev site: cirque-dev
```

D1 keeps 30 days of history on Workers Paid.

## Running against the real databases from your computer

`pnpm exec wrangler login` once, then for example:

```bash
# Seed the dev site with sample content (needs a strong admin password)
NODE_ENV=production CLOUDFLARE_ENV=dev SEED_ADMIN_PASSWORD='...' pnpm seed
```
