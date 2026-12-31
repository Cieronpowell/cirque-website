# Ticketing and accounts

The Cirque sells tickets on its own site. Fans pick tickets and pay by card right on the event page, get QR tickets by
email, and door staff scan them with a phone. Everything is managed in the admin at `/admin`.
Merch is sold the same way: see [merch.md](merch.md).

## Day to day

| Task | Where in the admin |
| --- | --- |
| Put an event on sale | Open the event's **Tickets** tab and press **Add new** under Ticket tiers: name (Early bird, Tier 1...), price, how many. The event page shows a buy form once it has an active tier. |
| Tier order | Tiers sell in **Sort order**. A later tier opens when every earlier one is sold out, has ended, or has a **Limit per person**. Give two tiers the same number to sell them side by side (e.g. GA and VIP). |
| Limit per person | Set **Limit per person** on a ticket tier (or in **Add an event**), e.g. 1 for Early bird. It counts everything that email address has bought or is holding for that tier, across orders; `name+tag@` and Gmail dot variants count as the same person. Blank = no limit. Someone determined can still use a second email address. The next tier opens alongside a limited one, so people can add full-price tickets for friends. Limit several tiers in a row and they all open together, along with the first one after them that has no limit. |
| Promo codes | **Tickets & sales → Promo codes**: % off tickets or $ off the order, an optional use limit, dates, and events or tiers it works for. **Tickets it covers** limits a % off to that many tickets in an order, dearest first. A 100% code issues free tickets without Square, for people who need a QR code. For names on the door, use the guest list. |
| Guest list | Switched on under **People → Features** (super admins). On the event's **Tickets** tab, type or paste names, one per line. `Alex Roy +2, with DJ Nova` lets Alex bring two people and shows the note at the door. Names already on the list are skipped, so tell two people with the same name apart, e.g. `Alex Roy (photographer)`. Guests don't use up tickets, so leave room for them in the tier quantities. The event's Overview shows how many are in. To undo a check-in, change **Arrived** on the guest. |
| Waitlist and passing tickets on | For sold-out nights, behind a feature flag. See [waitlist.md](waitlist.md). |
| Booking fee, GST, refund policy | **Tickets & sales → Ticketing settings**. GST is off until the Cirque is registered; when on it's added at checkout. |
| See or fix an order | **Tickets & sales → Orders**. Resend tickets, or refund the whole order (for a cancelled event) from the buttons at the top. To be told when a ticket email or payment fails, see [alerts.md](alerts.md). |
| Add to calendar | Switched on under **People → Features** (super admins). Adds links for Apple, Outlook and Google calendars to the event page, the tickets page and the ticket email. An event with no end time takes up four hours. If you change an event, people who already added it keep the old time until they add it again. |
| Day-before email | Switched on under **People → Features** (super admins). At noon the day before (Whistler time) everyone with a ticket gets the door time, which is the event's **Starts** time, the venue with directions, and their tickets again. Someone who buys after noon isn't sent one. It goes out 80 an hour until 9 PM. The order shows when under **Day-before email**. If you move the event, they get another the day before the new date. **Resend's free plan stops at 100 emails a day, ticket emails included, so use a paid plan before switching this on for a big night.** |
| Void a ticket | **Tickets & sales → Tickets**, set its status to Void. |
| Door | Open `cirquewhis.com/door` on an iPhone, log in, tap Start camera. Tonight's event is picked already. Green = let in, amber = already scanned, red = not valid, white = could not check (scan again). Green clears itself after 3 seconds; the others wait for a tap. No QR code? Find the person by name or email on the same page and tap **Let in** (a super admin switches this on under **People → Features**). With the guest list switched on, the same search finds guests too: a group can come in one at a time or all together. Codes can be typed in too. Admins also get a **Door scanner** link in the sidebar. |
| Stamp card for regulars | Switched on under **People → Features** (super admins). See [hand-stamps.md](hand-stamps.md). |
| Costs and other income | **Money → Income and expenses**: artist fees, venue, door takings from the Square reader, bar, sponsorship. Attach receipts. |
| Profit per event | **Accounts** in the sidebar (`/admin/accounting`). Filter by dates and download a CSV for the accountant. |

### The door app

The scanner can be put on a phone's home screen, where it opens full screen like any app. Nothing
to download from an app store, and it updates itself with the site.

- **iPhone:** open `cirquewhis.com/door` in Safari, tap Share (it may be behind the ••• button),
  then **Add to Home Screen**. Open it from the home screen, log in once more (the app doesn't
  share Safari's login) and allow the camera.
- **Android:** open it in Chrome and tap **Install app** on the page.

Staff stay logged in for as long as the scanner is open. A phone that hasn't had it open for 2
hours asks for the login again.

Set phones up before the night, not at the door. The app still needs signal: every ticket is
checked with the server so the same one can't get in twice. With no signal it opens to a
"No connection" page and comes back by itself. If the camera ever misbehaves in the app,
`/door` in Safari works the same way.

Door staff get their own login: **Team logins → Create**, set **Role** to *Door staff*. A door login can
only use `/door` to check tickets in. It can't open the admin, see orders or accounts, or change
content. Everyone else is an admin.

## How a sale works

1. A fan picks tickets on the event page. The site checks availability, applies any promo code,
   and **holds** the tickets for 10 minutes (Ticketing settings → hold minutes). One email can have
   one unpaid checkout at a time, and one internet address three, so nobody can hold a tier hostage.
2. The card form appears in the same box on the event page, with a countdown for the hold. It is
   Square's own form (Web Payments SDK): Square turns the card into a one-time token, and our
   server charges that token. Card numbers never touch our server. A declined card keeps the hold,
   so the fan can try another; "Change tickets" gives the hold back.
3. When the payment goes through, the order is marked paid, the tickets become valid, Square's fee
   is recorded, the tickets are emailed, and the fan lands on their order page. Square's webhook
   reports the same payment too, as a backup.
4. At the door each QR code works once.

**Apple Wallet:** on an iPhone, iPad or Mac, each ticket on the order page has an **Add to Apple Wallet**
link, and the ticket email has one per ticket. The pass shows the same QR code, so the door scanner needs
no change, and it appears on the Lock Screen around the event. It's only offered once Apple's certificate is
set up (below). A pass is a copy made when it's added: if the event's time or venue changes later, or the
ticket is refunded, the pass on the phone doesn't change (a refunded ticket is still refused at the door).
Adding it again replaces it with the new details. Emails sent before Wallet was set up don't have the link, but the
order page they link to does. Each pass can be fetched about 10 times a minute.

Overselling: holds are checked again after they are written, and released if a tier went over.
This works without database transactions, so it's safe on Cloudflare D1.
A payment that arrives after a hold timed out is honoured if the tickets are still there. If they
sold to someone else meanwhile, the payment is refunded automatically, the fan gets a sold-out
email, and the order has a note saying so. Two late payments for the last ticket can't both get in: a late
order is counted again once its tickets are back, and refunded if that's one too many. If the
Worker stopped between those two steps, the order would stay paid with the tier one order over: refund it by hand.

Refunds made in the Square dashboard are picked up too (via the refund webhooks) and show in the
accounts. A full refund voids the tickets.

## Setup (once)

Plain settings (`SITE_URL`, `SQUARE_ENVIRONMENT`, `EMAIL_FROM`) are set per site in
`wrangler.jsonc`. Secrets are GitHub repository secrets named `<NAME>_DEV` and
`<NAME>_PRODUCTION` (e.g. `SQUARE_ACCESS_TOKEN_DEV`); the deploy workflow sends them to the Worker
(see `WORKER_SECRETS` in `scripts/cloudflare/config.mjs`). For local development put them in `.env`
(see `.env.example`).

| Variable | What |
| --- | --- |
| `SITE_URL` | Public address, e.g. `https://cirquewhis.com`. Used for Square redirects and email links. |
| `SQUARE_ENVIRONMENT` | `production`, or `sandbox` for testing with Square's test cards. `fake` is only for local development and CI, and also needs `ALLOW_FAKE_PAYMENTS=1` and a localhost `SITE_URL`. |
| `SQUARE_ACCESS_TOKEN` | Square Developer dashboard → your application → Credentials. |
| `SQUARE_LOCATION_ID` | Square Developer dashboard → Locations. Use the location your door sales use, so everything lands in one place. |
| `SQUARE_APPLICATION_ID` | Square Developer dashboard → Credentials → Application ID. The card form needs it; it is public by design. |
| `SQUARE_WEBHOOK_SIGNATURE_KEY` | Square Developer dashboard → Webhooks → add a subscription for `payment.created`, `payment.updated`, `refund.created` and `refund.updated` with URL `SITE_URL/api/square/webhook`, then copy its signature key. |
| `RESEND_API_KEY`, `EMAIL_FROM` | Ticket emails via [Resend](https://resend.com). `EMAIL_FROM` must be on a domain verified in Resend. Without a key, emails are only written to the server log. |
| `APPLE_PASS_CERT`, `APPLE_PASS_KEY` | Apple Wallet passes. See [Apple Wallet setup](#apple-wallet-setup). Without both, Wallet isn't offered. |
| `APPLE_WWDR_CERT` | Optional. Apple's intermediate certificate (PEM, or base64 of the `.cer`), only needed if Apple replaces the G4 one built into the site. The log then says the certificate "was not issued by the Apple certificate in use". |

Test with `SQUARE_ENVIRONMENT=sandbox` and Square's sandbox credentials on the dev site before
switching production on.

## Square and email setup, step by step

Square gives every app two separate sets of keys: **Sandbox** (test money, used by
dev.cirquewhis.com) and **Production** (real money, used by cirquewhis.com). The dev site is
already set to `SQUARE_ENVIRONMENT=sandbox` in `wrangler.jsonc`, so only the keys are needed.

1. **Create the app.** Sign in at [developer.squareup.com](https://developer.squareup.com) with
   the Cirque's Square account, then **Applications → +** and name it "The Cirque website".
2. **Sandbox keys (dev site).** Open the app and switch the toggle at the top to **Sandbox**.
   - **Credentials:** copy the *Sandbox access token* into the GitHub secret
     `SQUARE_ACCESS_TOKEN_DEV`, and the *Sandbox application ID* (starts `sandbox-`) into
     `SQUARE_APPLICATION_ID_DEV`.
   - **Locations:** copy the test location's ID into `SQUARE_LOCATION_ID_DEV`.
   - **Webhooks → Subscriptions → Add subscription:** URL
     `https://dev.cirquewhis.com/api/square/webhook`, the newest API version, events
     `payment.created`, `payment.updated`, `refund.created` and `refund.updated`. Save, open it,
     click **Show** on the signature key, and copy it into `SQUARE_WEBHOOK_SIGNATURE_KEY_DEV`.
3. **Let Square past Cloudflare Access.** The dev site is login-protected, so Square's webhook
   would be stopped at the door. In Cloudflare **Zero Trust → Access → Applications**, add a
   self-hosted application for `dev.cirquewhis.com/api/square/webhook` with one policy whose action
   is **Bypass** and whose rule is **Everyone**. The webhook checks Square's signature itself, so
   this is safe. Nothing else on the dev site is opened up.
4. **Emails.** Create a key at [resend.com](https://resend.com), verify the domain
   `cirquewhis.com` there (it gives DNS records to add in Cloudflare), and save the key as
   `RESEND_API_KEY_DEV` (and later `RESEND_API_KEY_PRODUCTION`).
5. **Redeploy dev** (re-run the latest deploy on `develop`, or merge anything) so the Worker picks
   up the new secrets.

**Making a test purchase on dev:** add a tier to an event in the dev admin, buy a ticket on the dev
site, and pay with Square's test card **4111 1111 1111 1111**, any future expiry date, CVV **111**
and a real-looking postal code (e.g. V8E 0A1). Sandbox only accepts test cards, never real ones. To
see a decline, use card 4000 0000 0000 0002. After paying you land on the order page and the email
arrives. Square's sandbox seller dashboard (Developer Console → Sandbox test
accounts → Open in Square Dashboard) shows the test payments, and refunds made there flow into the
site's accounts like real ones.

**Going live:** repeat step 2 with the toggle on **Production**: the production access token and application ID,
your real location (the one the door card reader uses), saved as the `_PRODUCTION` secrets, and a
webhook to `https://cirquewhis.com/api/square/webhook` (no Access bypass needed). Square's staff advise a
final check with one real card purchase: add a $1 tier, buy one ticket, refund it from the order
page, then untick the tier's Active box.

## Apple Wallet setup

Wallet only accepts passes signed with a certificate Apple issued, which needs a paid
[Apple Developer Program](https://developer.apple.com/programs/enroll/) membership (yearly). On a Mac:

1. **Make a key and a certificate request.** In Terminal:

   ```sh
   cd ~/Desktop
   openssl req -new -newkey rsa:2048 -nodes -keyout cirque-wallet.key \
     -out cirque-wallet.certSigningRequest -subj "/CN=The Cirque tickets/C=CA"
   ```

2. **Get the certificate.** In [Certificates, Identifiers & Profiles](https://developer.apple.com/account/resources/identifiers/list/passTypeId),
   add an identifier of type **Pass Type IDs**, e.g. `pass.com.cirquewhis.ticket`. Then under **Certificates → +** pick
   **Pass Type ID Certificate**, choose that identifier, upload `cirque-wallet.certSigningRequest`, and download the
   `.cer` file (usually `pass.cer`).
3. **Save both as GitHub secrets**, for the dev site first:
   - `APPLE_PASS_CERT_DEV`: run `base64 -i ~/Downloads/pass.cer | pbcopy`, then paste.
   - `APPLE_PASS_KEY_DEV`: run `pbcopy < ~/Desktop/cirque-wallet.key`, then paste.

   For the live site save the same two values as `APPLE_PASS_CERT_PRODUCTION` and `APPLE_PASS_KEY_PRODUCTION`.
4. **Redeploy**, open an order on an iPhone and add a ticket. If the link isn't there, the Worker's log says why
   ("Apple Wallet is off: ...").

Keep `cirque-wallet.key` somewhere private, such as a password manager, and never send it to anyone. The team and pass
type are read from the certificate. **It runs out after about a year:** the link then disappears, passes already on phones
keep working, and repeating steps 1 to 3 brings it back.

The link is plain text because Apple forbids home-made versions of its badge. To use the official one, accept Apple's
artwork licence at [Add to Apple Wallet guidelines](https://developer.apple.com/wallet/add-to-apple-wallet-guidelines/),
download it, and swap it into `src/components/tickets/AddToWallet.tsx`.

## Code map

- `src/collections/ticketing/*`, `src/globals/TicketingSettings.ts`: CMS data.
- `src/lib/ticketing/service.ts`: checkout, holds, payment completion, check-in, refunds.
- `src/lib/ticketing/guests.ts`, `guestList.ts`: guest list adding, search and check-in.
- `src/lib/ticketing/buyer.ts`: who counts as the same buyer, for per-person limits.
- `src/lib/ticketing/dayBefore.ts`, `dayBeforeEmail.ts`, `dayBeforeEndpoint.ts`: the day-before email, sent by the hourly job.
- `src/lib/calendar.ts`, `src/app/(frontend)/events/[slug]/calendar`: calendar links and the `.ics` file.
- `src/lib/ticketing/square.ts`: Square REST client (plain `fetch`, Workers-friendly).
- `src/lib/ticketing/endpoints.ts`: `/api/square/webhook`, `/api/door/check-in`, `/api/door/search`,
  `/api/door/guest-check-in`, `/api/guest-list/:eventId/add`,
  `/api/orders-admin/:id/refund|resend`, `/api/accounting/export.csv`.
- `src/components/tickets/*`, `src/app/(frontend)/tickets/*`: buy form, card form, order page, QR images.
- `src/app/(door)/door/page.tsx`, `src/components/tickets/Scanner.tsx`: door login and scanner.
- `src/lib/wallet/*`, `src/app/(frontend)/tickets/wallet/[code]`: Apple Wallet passes. `scripts/wallet/images.mjs` redraws their images.
- `src/components/admin/*`: accounts page, order buttons, sidebar links.
