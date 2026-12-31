# Night camera

Every ticket comes with a disposable camera on the fan's phone. Behind the `nightCamera` feature
(**People → Features → Night camera**).

| When | What the fan sees |
| --- | --- |
| Before | A note on their tickets page that each ticket has a camera |
| From an hour before the start | **Open the camera** under each ticket: 12 shots, wound on by hand, never shown back |
| After the end | "Your photos are developing" |
| From the next noon in Whistler | Their photos, to save. The ones the team picked are on the event's page |

With no end time set, a night counts as six hours long. Set one under **Ends** on the event.

## Picking photos

**Events & DJs → Guest photos** lists every photo as soon as it arrives. Tick the good ones, press
**Edit**, and set them to **On the site**. They show under "From the floor" on the event's page once they
have developed. Delete anything that shouldn't exist: that removes the file too.

## Good to know

- Each camera has its own link, `/tickets/camera/<ticket code>`, so whoever bought four tickets can send
  three of them on. That code is also what gets someone in, so only send it to the person using the ticket.
- Photos are made on the phone (1080 × 1440, with the film look and date), so no location data is sent.
- Bad signal is fine while the page stays open: photos wait and are sent again. Closing the page loses
  any that haven't gone.
- Browsers inside other apps, such as Instagram, may not allow the viewfinder. The button then opens the
  phone's own camera. The site can't stop someone picking an old photo there.
- Until a photo develops only the team can open it. After that, only its owner can, unless it's on the site.
- A photo's develop time is set when it's taken. Changing the event's times during or after the night doesn't
  move photos already taken.
- Guest photos are left out of the nightly backup, because most are never published.

## The hourly job

`src/lib/camera/job.ts`, run with the other hourly jobs (`src/lib/cronJobs.ts`), does two things:

- **Emails each buyer once** when photos on their tickets have developed, with a link to every camera that
  has some. The order's **Photos email sent** shows when. An email that fails is tried again each hour for
  two days, and a problem alert says so. Nothing is sent while the feature is off.
- **Deletes photos not set to On the site, 30 days after they develop** (`KEEP_DAYS` in
  `src/lib/camera/rules.ts`), file included. They aren't in the backups, so this can't be undone. It
  keeps running while the feature is off, because fans were told their photos would go.

Emails go out through Resend. Its free plan stops at 100 a day, ticket emails included, so a busy night
needs a paid plan ([limits](https://resend.com/docs/knowledge-base/account-quotas-and-limits)). On the free
plan the rest go out the next day.
