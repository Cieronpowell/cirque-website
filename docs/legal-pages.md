# Privacy and terms pages

`/privacy` and `/terms` say what the Cirque does with people's details and what fans agree to when
they buy. The starting text was written from what the site does and is a draft, not legal advice: have
someone qualified read it before the site opens to the public.

**The pages ship switched off.** Before a super admin turns on **People → Features → Privacy and terms
pages**, open **Website → Privacy and terms** and:

1. Fill in the legal business name, the privacy officer and a mailing address. BC law asks for the
   first two. Blank ones are left off the pages.
2. Read both texts and change anything that isn't right.
3. Set **Last updated**.

While it's on, the pages are linked from the footer, the ticket and merch checkouts, and the mailing
list form. The refund policy (Ticketing settings) and merch returns policy (Merch settings) are added
to the Terms page by themselves, so they always match the checkout.

## Keeping it true

The starting text is in `src/lib/legal/defaults.ts`. Once someone saves the page in the admin, the saved
text is what fans see, and later changes to that file don't reach it.

So when a feature starts to collect, keep or share something new about people (a new form, a new company
that handles data, analytics), update `defaults.ts` in the same pull request **and** say in the pull
request that the text saved in the admin needs the same change.
