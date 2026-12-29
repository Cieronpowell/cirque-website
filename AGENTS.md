<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## The Cirque project rules

- Follow [CONTRIBUTING.md](CONTRIBUTING.md): feature branches into `develop` (dev site), release PRs into `master` (production), small commits, tests for every change (unit, integration, e2e), agent review on every PR, owner merges.
- Every new feature ships behind a feature flag, off by default, tested both on and off. See [docs/feature-flags.md](docs/feature-flags.md).
- Homepage designs each live in their own folder under `src/designs`, picked by a super admin instead of a flag. See [docs/designs.md](docs/designs.md).
- Payload CMS config is in `src/payload.config.ts`; collections in `src/collections`. After a schema change run `pnpm generate:types` and add a migration (`pnpm payload migrate:create <name>`).
- Hosted on Cloudflare Workers (D1 + R2). See docs/deploy.md. Don't add Node-only dependencies (e.g. sharp) without checking they run on Workers.
- Brand name is "the Cirque", never just "Cirque": "The Cirque" in logos, titles and at the start of a sentence, "the Cirque" mid-sentence, "The Cirque Whistler" in full. `tests/unit/brandName.test.ts` checks this.
- Brand look: vintage circus meets rave. Colours and fonts live in `src/app/(frontend)/globals.css`.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
