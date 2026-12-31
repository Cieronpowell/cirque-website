import type { Access, Payload, PayloadRequest } from 'payload'

/**
 * Every feature with an on/off switch. New features start here, switched off, and a super admin
 * turns them on under People → Features. How to add and retire one: docs/feature-flags.md.
 */
export const FEATURES = {
  appleWallet: {
    label: 'Apple Wallet tickets',
    description:
      'Fans on an iPhone can add their tickets to Apple Wallet. Also needs the Apple certificate to be set up.',
  },
  merchShop: {
    label: 'Merch shop',
    description:
      'Fans buy merch on the site by card, and collect it at an event or get it delivered in Whistler. Adds stock to Merch items, and Merch orders and Merch settings to the menu. Links to orders already placed keep working when this is off.',
  },
  shrinkPhotos: {
    label: 'Smaller, faster photos',
    description:
      'New photos are shrunk as they are uploaded, so pages load faster and take up less space. The original is not kept.',
  },
  bulkPhotoUpload: {
    label: 'Upload lots of photos at once',
    description:
      'Adds an Add photos page: drop in a whole night of photos, tag the DJs and put them straight into a gallery.',
  },
  guestList: {
    label: 'Guest list',
    description: "Add names to an event's guest list, and let door staff find them and check them in on the door page.",
  },
  handStamps: {
    label: 'Hand stamps',
    description:
      'Every night a fan comes to puts an ink stamp on their stamp card. The link to it is in their ticket email. Set what a full card gets under Ticketing settings, and the door page tells staff when someone fills one.',
  },
  crews: {
    label: 'Crews',
    description:
      'After buying, a fan can start a crew and send friends a link. Everyone who buys through it joins a human pyramid, one acrobat per ticket. Set a reward for big crews under Ticketing settings.',
  },
  nightCamera: {
    label: 'Night camera',
    description:
      'Every ticket comes with a 12-shot disposable camera on the fan’s phone. It works during the event, and the photos develop at noon the next day. Fans get an email when they are ready. You pick which go on the event page, under Guest photos, and the rest are deleted after 30 days.',
  },
  doorLookup: {
    label: 'Find tickets by name at the door',
    description:
      'Door staff can look someone up by name, email or order number and let them in without their QR code. Staff see names and part of each email.',
  },
  waitlist: {
    label: 'Waitlist and ticket pass-on',
    description:
      "When a night sells out, fans can join a waitlist. Someone who can't make it can pass their ticket on: the next person in line pays for it, and only then does the first owner get their money back. Choose who covers the card fee under Tickets & sales → Ticketing settings. Tickets already passed on keep working when this is off.",
  },
  contacts: {
    label: 'Contacts book',
    description:
      'A private list of phone numbers, emails and notes for venues, DJs, the team, suppliers and anyone else. Only admins see it.',
  },
  newsletterExport: {
    label: 'Newsletter export',
    description:
      'Download the mailing list from Signups, with an unsubscribe link for each person to put in your emails. Links already sent keep working when this is off.',
  },
  legalPages: {
    label: 'Privacy and terms pages',
    description:
      'Shows the Privacy and Terms pages, with links in the footer, at checkout and by the mailing list form. Check the wording and fill in your details under Website → Privacy and terms first.',
  },
  problemAlerts: {
    label: 'Problem alerts',
    description:
      'Tells you on Home, and by email, when a ticket email, payment, refund or hourly job fails. Set where the emails go under Website → Problem alerts.',
  },
  adminApp: {
    label: 'Admin app',
    description:
      'Put the admin on a phone or computer like any other app, with its own icon and full screen. Home shows how to add it.',
  },
  backups: {
    label: 'Automatic backups',
    description:
      'Every night, saves a private copy of everything in the database, and keeps a second copy of every photo. Home warns you if a backup is missed.',
  },
  linkPreviews: {
    label: 'Posters on shared links',
    description:
      'Links to the site show a picture when shared on WhatsApp, Instagram or in messages: the poster for an event, the photo for a DJ or venue, and the Cirque sign for other pages.',
  },
  sitemap: {
    label: 'Page list for Google',
    description: 'Gives search engines a list of every published event, DJ and venue, so new ones are found sooner.',
  },
  runSheet: {
    label: 'Run sheet',
    description:
      "Set times and jobs for each event, with a live view for the night and a link the DJs and crew can open without a login. Adds a Run sheet tab to events. Crew links stop working while this is off.",
  },
  moneyForecast: {
    label: 'Money forecast',
    description:
      'Shows how many people an event needs to cover its costs, and what it makes at any turnout or ticket price. Adds a Forecast tab to events.',
  },
  tonight: {
    label: 'Tonight page',
    description:
      "On the night, an event's page shows who is on now, who is next, the set times and how to get home, from 3 hours before doors. Set times come from the Run sheet, so switch that on too. Adds Getting home to the menu, and the address /tonight, which opens whichever event is on.",
  },
  addToCalendar: {
    label: 'Add to calendar',
    description: "Links on an event's page, the tickets page and the ticket email that put the night in a fan's phone calendar.",
  },
  dayBeforeEmail: {
    label: 'Day-before email',
    description:
      'At noon the day before an event, emails everyone with a ticket the door time, venue and their tickets again. It is one more email per order, and the free Resend plan stops at 100 emails a day, so check the plan first.',
  },
} as const satisfies Record<string, { label: string; description: string }>

export type FeatureKey = keyof typeof FEATURES

export const isFeatureKey = (key: unknown): key is FeatureKey => typeof key === 'string' && Object.hasOwn(FEATURES, key)

async function switchedOn(payload: Payload): Promise<readonly string[]> {
  const { enabled } = await payload.findGlobal({ slug: 'feature-flags', depth: 0 })
  return enabled ?? []
}

/** Whether a feature is switched on. Anything never switched on is off. Server only. */
export async function isFeatureOn(payload: Payload, key: FeatureKey): Promise<boolean> {
  return (await switchedOn(payload)).includes(key)
}

/** What each request has already looked up, so many access checks in one request read the switches once. */
const askedBy = new WeakMap<PayloadRequest, Promise<readonly string[]>>()

/**
 * An access rule that refuses everyone while the feature is off. On a collection's `read`, that also
 * takes it out of the admin menu.
 */
export const whenFeatureOn =
  (key: FeatureKey, access: Access): Access =>
  async (args) => {
    let enabled = askedBy.get(args.req)
    if (!enabled) askedBy.set(args.req, (enabled = switchedOn(args.req.payload)))
    return (await enabled).includes(key) ? access(args) : false
  }
