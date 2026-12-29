# Feature flags

New features ship switched off. A super admin turns them on, or off again, in the admin under
**People → Features**. A change is live on the next page load, with no deploy.

The dev site and the live site each keep their own switches, so a feature can be on in dev while it
is still off for fans.

Homepage designs are the exception: they are picked one at a time under **Website → Homepage design**
instead of having a flag each. See [designs.md](designs.md).

## Who can do what

| Login | Can do |
| --- | --- |
| Super admin | Everything an admin can, plus switch features and manage other super admins |
| Admin | Runs the site: events, tickets, money, content and other logins. Can't see Features |
| Door staff | The door scanner only |

The first login made on a new site is a super admin. When this was added, the oldest admin login on
each site became its super admin. Only a super admin can make another one (**People → Team logins →
Role**), and nobody can delete or
downgrade their own super admin login, so there is always at least one. The one gap is two super
admins downgrading each other at the same moment. If that ever left none, a developer would have to
set a login's role back in the database.

## Adding a flag

1. Add an entry to `FEATURES` in `src/lib/featureFlags.ts`, with a name and a description a
   non-developer will understand. No migration is needed. Run `pnpm generate:types`.
2. Check it on the server everywhere the feature can be reached: pages, endpoints, server actions,
   emails, scheduled jobs and menus. Hiding a button is not enough.

   ```ts
   if (!(await isFeatureOn(payload, 'myFeature'))) notFound()
   ```

   In a Payload hook or endpoint, pass `req.payload`. For a new collection, wrap its access rules:
   `read: whenFeatureOn('myFeature', adminOnly)`, and the same for create, update and delete. Refusing
   `read` also takes it out of the admin menu; `admin.hidden` can't check a flag because it isn't
   async. A client component can't check a flag either, so check in the server component above it.

3. Read the flag at request time. A page that checks one must not be prerendered
   (`export const dynamic = 'force-dynamic'`).
4. Test it on and off. In integration tests, use
   `payload.updateGlobal({ slug: 'feature-flags', data: { enabled: ['myFeature'] } })`; in e2e tests,
   use `switchFeatures` from `tests/helpers/seedTickets.ts`. Switch it back off afterwards.

A flag hides a feature. It doesn't undo database changes, so migrations still run on deploy.

## Retiring a flag

Once a feature is on for good, delete its checks and its `FEATURES` entry. A leftover saved switch
is ignored and cleared at the next save.
