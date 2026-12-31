# Problem alerts

When something breaks on the site, the team hears about it: at the top of **Needs you** on the admin
Home screen, and by email. It ships switched off. A super admin turns on **Problem alerts** under
**People → Features**.

## What raises one

| Problem | When |
| --- | --- |
| Ticket or merch email | Sending failed, or a paid order still has no email after 10 minutes (checked hourly, for a week). Closes itself when the email is sent again. |
| Day-before email | Sending stopped part way, e.g. the daily limit ran out. It tries again every hour until 9 PM the day before, and closes itself once the rest have gone. An address that was refused gets its own alert and isn't tried again: mark that one as fixed once you've dealt with it. |
| "Sorry, it sold out" email | Sending failed, so the fan doesn't know their late payment was refunded. |
| Payment | Square is down or refuses our keys, took too little, was paid at another location, or a card was charged but the order didn't finish. A declined card never raises one. |
| Refund | An automatic refund failed, or Square rejected a refund. |
| Square messages | A webhook had a bad signature, or handling it failed. |
| Hourly job | The photo gallery job failed, or couldn't make one event's gallery. The day-before email job failed. A database or photo backup failed; this one closes itself when a backup works. |

The same problem happening again adds to its count instead of making a new alert. The first problem of
each kind is emailed at once; more of that kind in the next hour go in one email from the hourly
job, so an outage on a big night doesn't send hundreds.

## Setup

1. In Cloudflare, open **Email → Email Routing → Destination addresses** and check the inbox that should
   get alerts is listed and verified. The inbox that `contact@cirquewhis.com` forwards to already is.
2. In the admin, open **Website → Problem alerts** and put in that same inbox. Don't use a
   `@cirquewhis.com` address: Cloudflare only delivers these to verified destination addresses.

Alerts go through Cloudflare (the `ALERT_EMAIL` binding in `wrangler.jsonc`), not Resend, because
Resend is often the thing that broke. A wrong inbox can't be spotted by the site, so check the first alert
arrives. If Cloudflare refuses, Resend is tried. If both fail, the
hourly job tries again.

## Adding one

Call `raiseAlert(payload, {...})` from `src/lib/alerts` next to the log line, and await it. It never throws, and
checks the flag itself. Give it a `key` that names the problem (`refund:C-123`), and write the
title and detail for someone who doesn't know the code.

If the whole site or its database is down, it can't raise anything. That needs a check from outside: see [uptime.md](uptime.md).
