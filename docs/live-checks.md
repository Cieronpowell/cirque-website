# Checks on the running sites

These run on the real dev and production sites, not on a copy. They catch what the other tests
can't: a bad key, a Cloudflare setting, or Square changing something.

| Check | When | What it does |
| --- | --- | --- |
| **Check the site after deploying** (in the Deploy workflow) | After each deploy to dev or production | Opens the main pages, an event, the admin login and the door. Changes nothing. |
| **Nightly test purchase** | About 5 or 6 AM in Whistler, and from the Actions tab | Buys a $1 ticket on dev with Square's test card, then refunds it in Square and waits for the order to say so. |

The nightly purchase only ever runs on dev, which uses Square's sandbox, so no real money moves. It
uses an event called "Nightly test event (please leave)", which it makes itself, puts back on sale if
someone changes it, and clears of orders older than 14 days. Its emails go to Resend's test inbox.

GitHub emails you when one fails. Open the run: the log says which step failed, and the nightly one
keeps a screenshot.

- **After a deploy:** open the site, and [roll back](deploy.md#rollback) if it's broken.
- **Nightly, at the refund:** check that Square's sandbox webhook still points at dev
  ([ticketing.md](ticketing.md)).

## Setting it up (once)

The dev site is behind Cloudflare Access, so the checks need their own key to get in. Until it's
added, both checks skip dev with a warning. Production needs nothing.

1. **Make the key.** [Cloudflare Zero Trust](https://one.dash.cloudflare.com) → **Access controls** →
   **Service credentials** → **Service Tokens** → **Create Service Token**. Name it `GitHub checks`, pick a
   duration (**Non-expiring** saves renewing it), and generate it. Keep the page open: the secret is shown once.
2. **Let it in.** Zero Trust → **Access controls** → **Applications** → the `dev.cirquewhis.com` application →
   **Policies** → add a policy named `GitHub checks` with the action **Service Auth**, and include
   **Service Token** → `GitHub checks`. Save the application.
3. **Give it to GitHub.** Repository → **Settings** → **Secrets and variables** → **Actions** → **New repository
   secret**, twice. Paste only the value, without the `CF-Access-Client-Id:` in front:
   - `CF_ACCESS_CLIENT_ID_DEV`: the Client ID (ends in `.access`)
   - `CF_ACCESS_CLIENT_SECRET_DEV`: the Client Secret
4. **Try it.** Actions → **Nightly test purchase** → **Run workflow** on `develop`.

If the key ever leaks, delete the service token in Cloudflare; it stops working at once.
