# Backups

While **People → Features → Automatic backups** is on, the site keeps its own copies of everything:

| What | When | Kept for |
| --- | --- | --- |
| The whole database, nightly | Every night after 4 AM in Whistler | 90 days |
| The whole database, monthly | The first backup of each month | 7 years |
| Every photo and file | Within the hour of being uploaded | Until someone deletes it by hand |

The database holds events, orders, tickets, guests, contacts, newsletter signups, logins and the
accounts. Monthly copies stay 7 years because the CRA wants tax records kept for 6 years after the
end of the tax year.

This is on top of Cloudflare's own rewind (D1 Time Travel), which can take the database back to any
minute of the last 30 days. **For something that broke this month, use that first**: it loses less.
See [deploy.md](deploy.md#rollback).

## Seeing them

Super admins have a **Backups** page in the admin menu (`/admin/backups`) while the feature is on. It
shows whether backups are healthy, every database copy with its size and how long it is kept, and how
many photos are copied. Its code is `src/components/admin/BackupsBody.tsx` and
`src/lib/backups/overview.ts`.

**Back up now** saves an extra copy straight away, for just before a big change. It is named by date
and time (`2027-01-31-1645`), kept 90 days like a nightly one, and doesn't replace that night's copy.

The page can't download or restore a copy. A copy holds every customer's details and everyone's
login, and a restore replaces the whole site, so both need access to Cloudflare or GitHub as well.

## Where they are

In private Cloudflare R2 buckets, `cirque-backups` (production) and `cirque-backups-dev` (dev), in
eastern North America, away from the originals in the west:

```
daily/2027-01-31.sql.gz
daily/2027-01-31-1645.sql.gz  made with Back up now
monthly/2027-01.sql.gz
photos/<file name>
status/photos-checked      when every photo was last known to be copied
```

They hold customers' details, so never make these buckets public, and never put a backup in this
repository, a pull request, or a GitHub Actions artifact.

Nothing, the site included, can delete or change a nightly copy for 30 days, or a monthly copy for a
year. Both that and the deleting of old copies are bucket rules in
`scripts/cloudflare/backupRules.mjs`, set again on every deploy. If setting them
fails, the deploy carries on with a "Backup rules" warning on its run page: check that the
`CLOUDFLARE_API_TOKEN` can edit Workers R2 Storage, then deploy again.

They are in the same Cloudflare account as the site, so they don't protect against losing the
account itself. For that, download a monthly copy now and then (R2 → the bucket → `monthly/`) and
keep it somewhere private and encrypted.

## How it works

The hourly job (`src/lib/cronJobs.ts`) calls `/api/cron/backup`, which saves tonight's database copy
if it isn't there yet and copies any new or changed photo. A run that fails is tried again an hour
later. It all happens inside Cloudflare, through the site's own bindings, so there is no extra key to
look after and the site keeps selling tickets while it runs.

The whole database is read into memory at once, so all of a backup is from the same moment. Each
backup notes its size, and Home says so once it passes 15 MB, well before a Worker's 128 MB of memory
runs out. The fix then is to copy the tables in parts.

Photos are copied up to 300 at a time, which relies on the Workers Paid plan the site already needs.

With **Problem alerts** on ([alerts.md](alerts.md)), a backup that fails is also emailed straight away.

## If Home says a backup was missed

Home shows a **Backups** line under "Needs you" when the newest copy is more than a day old.

1. Just switched on? Give it an hour, or a few hours if there are many photos.
2. Otherwise open Cloudflare → Workers & Pages → the Worker → Logs and search for `backup failed`.
   The reason is in that line.
3. "Getting big" means backups still work, but a developer should change how the copy is made (see above).

## Restoring the database

**This replaces everything in the database.** Sales, signups and edits made since the backup are
lost from the site, though Square still has the payments. Stop ticket sales first (untick Active on
the ticket tiers), so nobody buys while it runs.

1. GitHub → Actions → **Restore a backup** → Run workflow.
2. Pick the site, and type the backup's name from the Backups page: a date (`2027-01-31`), a
   date and time (`2027-01-31-1645`) or a month (`2027-01`).
3. Type the site's name to confirm, and run it.

It loads the backup, checks every table has the right number of rows, then applies any newer
database changes. The load happens completely or not at all. The **Restore** step prints a command
that undoes it, which works for 30 days.

Then, before anything else:

- **Delete again anyone who asked for their data to be deleted after the backup's date.** The restore
  brings them back. Search the support inbox for those requests, and remove them in the admin.
- Remove newsletter signups who unsubscribed since then, so they aren't emailed.
- Check the switches under People → Features. Those that were on at the time are on again, and
  everyone has the password they had on that date.

Try it on **dev** once before you ever need it on production.

## Restoring photos

A photo that is still in **Photos & files** but whose file has gone is put back by itself within the
hour. That includes photos a database restore brings back.

A photo someone deleted in the admin stays deleted. To get it back, download it from `photos/` in the
backup bucket and upload it again. The one exception is a new photo uploaded under exactly the same
file name, which replaces the old copy.

## When someone asks for their data to be deleted

Deleting them in the admin doesn't change the copies already made. Nightly copies go after 90 days,
but monthly ones last 7 years. Keep the request, so they can be deleted
again if an older backup is ever restored. To remove a photo for
good, delete it in the admin first, then from `photos/` in the backup bucket.
