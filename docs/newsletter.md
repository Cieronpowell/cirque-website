# Newsletter

The signup forms on the site collect emails into **People → Signups**. The site doesn't send newsletters
itself: download the list and send from the email tool of your choice.

**The export ships switched off.** A super admin turns it on under **People → Features → Newsletter export**
(see [feature-flags.md](feature-flags.md)).

## Sending a newsletter

1. On **Signups**, press **Download the mailing list**. The CSV has each person's email, name, the day they
   signed up and their own unsubscribe link. People who have unsubscribed aren't in it.
2. Import it into your email tool and put the *Unsubscribe link* column in the email as a merge field. The
   links are personal, so never paste one person's link into an email to everyone.
3. Download a fresh list each time. If your tool keeps its own copy, also press **Download who unsubscribed**
   and remove those people from it.

## Unsubscribing

The link opens a page that asks the reader to confirm, because mail scanners open every link in an email.
The same page lets them come back. If the
email of someone who left is typed into a signup form, they stay off the list and get an email with a link to
that page (one a day at most), because anyone could have typed it. If someone asks you directly, open them in Signups
and fill in **Unsubscribed**.

Don't delete people who unsubscribe, unless they ask: their record is what tells you to take them out of other
tools. The privacy page says this too.

## For developers

- Links are signed with `PAYLOAD_SECRET` (`src/lib/newsletter/unsubscribe.ts`). **Changing that secret breaks
  the links in every email already sent.** Changing someone's email address in the admin breaks their old links.
- The unsubscribe page isn't behind the flag, so links already sent work even when the export is off.
