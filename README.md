# Cirque Whistler

Website and CMS for Cirque, a Whistler, BC music and events crew: club nights, the annual circus
festival, promotions and pop-ups.

- **Site:** Next.js (App Router), React, TypeScript, Tailwind CSS v4
- **CMS:** [Payload](https://payloadcms.com) 3, running inside the same Next.js app at `/admin`
- **Database:** SQLite file for local development, Postgres in CI and production

## What editors can manage (at `/admin`)

| Section | What it does |
| --- | --- |
| Events | Dates, venue, category, image, lineup, ticket link. Draft or published. |
| Pages | Simple pages. The page with slug `about` is the About page. |
| Gallery | Photos for the Gallery page, optionally linked to an event. |
| Merch | Products with price, sizes, stock and a buy link. |
| Signups | Emails collected from the newsletter forms. Private. |
| Site settings | Homepage tagline, hero image, the four category cards, social links. |

## Run it locally

Needs Node 22 (see `.nvmrc`) and pnpm 10.

```bash
cp .env.example .env      # then set PAYLOAD_SECRET to a long random string
pnpm install
pnpm dev                  # http://localhost:3000, admin at /admin
pnpm seed                 # optional: sample events, About page and merch
```

`pnpm seed` creates an admin login from `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`. All seeded
content is sample content to replace.

To run against Postgres like production: `docker compose up -d`, set
`DATABASE_URL=postgres://cirque:cirque@localhost:5432/cirque`, then `pnpm migrate`.

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Dev server |
| `pnpm build` / `pnpm start` | Production build and server |
| `pnpm lint` / `pnpm typecheck` | ESLint and TypeScript |
| `pnpm test:unit` | Unit tests (Vitest) |
| `pnpm test:int` | Integration tests against the database (Vitest) |
| `pnpm test:e2e` | End-to-end tests (Playwright) |
| `pnpm migrate` | Apply Postgres migrations |
| `pnpm generate:types` | Regenerate `src/payload-types.ts` after schema changes |

## Contributing

Branching, required tests, review, deploys and rollback: [CONTRIBUTING.md](CONTRIBUTING.md).
