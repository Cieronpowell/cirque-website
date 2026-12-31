# The Cirque Whistler

Website and CMS for the Cirque, a Whistler, BC music and events crew: club nights, the annual circus
festival, promotions and pop-ups.

- **Site:** Next.js (App Router), React, TypeScript, Tailwind CSS v4
- **CMS:** [Payload](https://payloadcms.com) 3, running inside the same Next.js app at `/admin`
- **Hosting:** Cloudflare Workers via OpenNext, with D1 (database) and R2 (images)
- **Database locally:** a local copy of D1 that Wrangler keeps in `.wrangler/`. No setup needed.

## What editors can manage (at `/admin`)

| Section | What it does |
| --- | --- |
| Events | Dates, venue, category, image, lineup, ticket link. Draft or published. |
| Venues | Name, address, capacity, map link and photo. Each gets a page at `/venues/<slug>` listing its events. Team notes (contact, load-in, curfew) are for admins only. |
| Pages | Simple pages. The page with slug `about` is the About page. |
| Team members | The people under "The team" on the About page: name, what they do, photo, short bio, Instagram. Drag rows to reorder. |
| Galleries | One photo gallery per event, created automatically once the event has ended (hourly Worker cron, `custom-worker.ts`). Add photos after the night; it shows at the bottom of the event page and on the Gallery page. |
| Merch | Products with price and stock by size, sold on the site. See [docs/merch.md](docs/merch.md). |
| Signups | Emails collected from the newsletter forms. Private. See [docs/newsletter.md](docs/newsletter.md). |
| Site settings | Homepage tagline, hero image, the four category cards, social links. |
| Privacy and terms | The text of `/privacy` and `/terms`, and the business details on them. See [docs/legal-pages.md](docs/legal-pages.md). |
| Getting home | Taxis and buses shown on an event's page on the night. See [docs/planning.md](docs/planning.md#tonight-page). |
| Features | On/off switches for new features. Super admins only, see [docs/feature-flags.md](docs/feature-flags.md). |

## Run it locally

Needs Node 22 (see `.nvmrc`) and pnpm 10.

```bash
cp .env.example .env      # then set PAYLOAD_SECRET to a long random string
pnpm install
pnpm dev                  # http://localhost:3000, admin at /admin
pnpm seed                 # optional: sample events, About page and merch
pnpm seed:sample          # optional: a full sample season (see below)
```

`pnpm seed` creates an admin login from `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`. All seeded
content is sample content to replace.

`pnpm seed:sample` adds a lot more: the real DJs and nights from
[Instagram](https://www.instagram.com/thecirquewhis/), made-up nights so there are always 8 upcoming
events, a draft, 7 venues, filled galleries, ticket tiers with made-up orders and checked-in tickets, accounting
entries, merch and 40 newsletter signups. `--reset` replaces it with fresh dates, `--remove`
deletes it. It only ever touches sample content (slugs and photos starting `sample-`), and it
refuses to run against the production database. To seed the dev site, run the **Seed dev site**
workflow in GitHub Actions from `develop`.

To try the real Worker locally: `pnpm build:worker && pnpm preview:test`. It runs at
http://localhost:8787 using the local `test` database.

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Dev server |
| `pnpm build` | Next.js production build |
| `pnpm build:worker` / `pnpm preview:test` | Build the Cloudflare Worker and run it locally |
| `pnpm run deploy` | Deploy (CI does this; see docs/deploy.md) |
| `pnpm lint` / `pnpm typecheck` | ESLint and TypeScript |
| `pnpm test:unit` | Unit tests (Vitest) |
| `pnpm test:int` | Integration tests against the database (Vitest) |
| `pnpm test:e2e` | End-to-end tests (Playwright) |
| `pnpm test:e2e:square` | Checkout tests against a stand-in Square (needs `pnpm build:worker`) |
| `pnpm migrate` | Apply migrations to the local database |
| `pnpm generate:types` | Regenerate `src/payload-types.ts` and `cloudflare-env.d.ts` |

## Contributing

Branching, required tests, review and rollback: [CONTRIBUTING.md](CONTRIBUTING.md).
Hosting and deploys: [docs/deploy.md](docs/deploy.md).

## Ticketing

Ticket sales, door scanning and accounts are described in [docs/ticketing.md](docs/ticketing.md).
The waitlist and passing tickets on: [docs/waitlist.md](docs/waitlist.md).
The admin as a phone app: [docs/admin-app.md](docs/admin-app.md).
Run sheets, the Tonight page and money forecasts: [docs/planning.md](docs/planning.md).
Hearing about problems: [docs/alerts.md](docs/alerts.md) and [docs/uptime.md](docs/uptime.md).
