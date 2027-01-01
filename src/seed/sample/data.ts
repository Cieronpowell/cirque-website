/**
 * Sample content for the dev site: DJs, a season of events either side of today, galleries,
 * ticket sales, accounting entries, merch and newsletter signups.
 *
 * The DJs, past events and New Year's Eve are real, taken from the posters on
 * instagram.com/thecirquewhis. Everything about sales, money and guests is made up.
 *
 * Everything here is plain data built from a fixed random seed and a "now", so the unit tests can
 * check it without a database. `index.ts` writes it to Payload.
 */
import type { MerchSize } from '../../lib/merch/sizes'
import { hasEnded } from '../../lib/eventQueries'
import { slugify } from '../../lib/slugField'
import { computeTotals } from '../../lib/ticketing/pricing'

export type Category = 'club-nights' | 'festival' | 'promotions' | 'events'

/** Every sample order and signup uses this domain, so they're easy to spot and remove. */
export const SAMPLE_EMAIL_DOMAIN = 'example.com'
/**
 * Sample events, DJs and photo filenames start with this, so removing them can never touch real
 * content (a real event can't end up with a sample slug by accident).
 */
export const SAMPLE_PREFIX = 'sample-'
/** Written to the notes of sample orders and ledger entries. */
export const SAMPLE_NOTE = 'Sample data (pnpm seed:sample). Safe to delete.'

/**
 * Sample data must never reach the production site. The Payload CLI only uses a real Cloudflare
 * database when NODE_ENV=production, and an empty CLOUDFLARE_ENV means the production one.
 */
export function assertNotProduction(env: Record<string, string | undefined>) {
  const remote = env.NODE_ENV === 'production' && env.LOCAL_BINDINGS !== '1'
  if (remote && !['dev', 'test'].includes(env.CLOUDFLARE_ENV ?? '')) {
    throw new Error('Refusing to add or remove sample data on the production database. Set CLOUDFLARE_ENV=dev for the dev site.')
  }
}

/** A small deterministic random generator (mulberry32), so every run builds the same data. */
export function random(seed: number) {
  let a = seed >>> 0
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return {
    next,
    int: (min: number, max: number) => min + Math.floor(next() * (max - min + 1)),
    pick: <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)],
  }
}

export type SampleImage = { file: string; alt: string; djs: string[] }

/** Photos in src/seed/sample/images, with the DJs tagged in each. */
export const SAMPLE_IMAGES: SampleImage[] = [
  { file: 'crowd-1.jpg', alt: 'Hands up under the lasers', djs: ['4shore'] },
  { file: 'crowd-2.jpg', alt: 'Blue beams over a packed floor', djs: ['white-chocolate'] },
  { file: 'crowd-3.jpg', alt: 'Peak time on the dance floor', djs: ['4shore', 'suski'] },
  { file: 'crowd-4.jpg', alt: 'Purple haze and a full room', djs: ['eeda'] },
  { file: 'crowd-5.jpg', alt: 'Strobes at the stroke of midnight', djs: ['suski'] },
  { file: 'crowd-6.jpg', alt: 'Confetti over the crowd', djs: [] },
  { file: 'crowd-7.jpg', alt: 'Spotlights sweep the dance floor', djs: ['50cal'] },
  { file: 'crowd-8.jpg', alt: 'Last track of the night', djs: ['4shore'] },
  { file: 'bigtop-1.jpg', alt: 'The big top lit up at night', djs: ['white-chocolate', 'eeda'] },
  { file: 'bigtop-2.jpg', alt: 'Crowd outside the big top at dusk', djs: [] },
  { file: 'dj-1.jpg', alt: '4Shore behind the decks', djs: ['4shore'] },
  { file: 'dj-2.jpg', alt: 'Suski in the booth', djs: ['suski'] },
  { file: 'dj-3.jpg', alt: 'White Chocolate mid-mix', djs: ['white-chocolate'] },
  { file: 'dj-4.jpg', alt: 'Eeda on the decks', djs: ['eeda'] },
  { file: 'dj-5.jpg', alt: '50Cal in the spotlight', djs: ['50cal'] },
  { file: 'dj-6.jpg', alt: 'Jallen warming up the room', djs: ['jallen'] },
  { file: 'merch-1.jpg', alt: 'Red Big Top tee', djs: [] },
  { file: 'merch-2.jpg', alt: 'Black toque from the Cirque', djs: [] },
  { file: 'merch-3.jpg', alt: 'Sepia Ringmaster tee', djs: [] },
]

export type SampleDJ = {
  slug: string
  name: string
  genres: string[]
  basedIn: string
  resident: boolean
  shortBio: string
  bio: string[]
  photo?: string
  links: Partial<Record<'instagram' | 'soundcloud' | 'spotify' | 'residentAdvisor', string>>
}

/** The artists on the Cirque's posters. Genres are the ones on their own poster; bios only say what they played. */
export const SAMPLE_DJS: SampleDJ[] = [
  {
    slug: '4shore',
    name: '4Shore',
    genres: ['Hard Groove', 'Hard House', 'Techno', 'Trance'],
    basedIn: 'Whistler, BC',
    resident: true,
    shortBio: 'Hard groove, hard house, techno and trance.',
    bio: ['4Shore has played almost every night the Cirque has put on, from the first summer weekend to Ullr All Night.'],
    photo: 'dj-1.jpg',
    links: { instagram: 'https://www.instagram.com/foursh4re/' },
  },
  {
    slug: 'suski',
    name: 'Suski',
    genres: ['UKG', 'Hard House', 'Speed Garage', 'Bassline'],
    basedIn: 'Whistler, BC',
    resident: true,
    shortBio: 'UKG and speed garage, with plenty of bassline.',
    bio: ['Suski has been on the bill since the first summer weekend, and played the Winter Edition and Ullr All Night.'],
    photo: 'dj-2.jpg',
    links: { instagram: 'https://www.instagram.com/ethansuski/' },
  },
  {
    slug: 'white-chocolate',
    name: 'White Chocolate',
    genres: ['Speed Garage', 'Bassline'],
    basedIn: 'Whistler, BC',
    resident: true,
    shortBio: 'Speed garage and bassline.',
    bio: ['White Chocolate opened the September fundraiser and went back to back with Jallen at the Winter Edition.'],
    photo: 'dj-3.jpg',
    links: { instagram: 'https://www.instagram.com/jakobcadeau/' },
  },
  {
    slug: 'eeda',
    name: 'Eeda',
    genres: ['Hard Groove', 'Bounce', 'Techno'],
    basedIn: 'Whistler, BC',
    resident: true,
    shortBio: 'Hard groove, bounce and techno.',
    bio: ['Eeda went back to back with 50Cal at the September fundraiser and closed Meet the Momma\'s.'],
    photo: 'dj-4.jpg',
    links: { instagram: 'https://www.instagram.com/idaglargaard/' },
  },
  {
    slug: '50cal',
    name: '50Cal',
    genres: ['Bassline', 'Drum & Bass'],
    basedIn: 'Whistler, BC',
    resident: true,
    shortBio: 'Bassline and drum and bass.',
    bio: ['50Cal went back to back with Eeda at the September fundraiser and returned for Meet the Momma\'s.'],
    photo: 'dj-5.jpg',
    links: { instagram: 'https://www.instagram.com/fty.cal/' },
  },
  {
    slug: 'jallen',
    name: 'Jallen',
    genres: ['Tech House', 'Garage'],
    basedIn: 'Whistler, BC',
    resident: false,
    shortBio: 'Tech house and garage.',
    bio: ['Jallen played both summer parties and went back to back with White Chocolate at the Winter Edition.'],
    photo: 'dj-6.jpg',
    links: { instagram: 'https://www.instagram.com/jackson.allen__/' },
  },
  {
    slug: 'lingg',
    name: 'Lingg',
    genres: ['Hardstyle', 'Techno', 'UKG'],
    basedIn: 'Whistler, BC',
    resident: false,
    shortBio: 'Hardstyle, techno and UKG.',
    bio: ['Lingg played both summer parties and went back to back with Donny Star at the Winter Edition.'],
    links: {},
  },
  {
    slug: 'donny-star',
    name: 'Donny Star',
    genres: ['UKG', 'Groove'],
    basedIn: 'Whistler, BC',
    resident: false,
    shortBio: 'UKG and groove.',
    bio: ['Donny Star played Vol 2.0 and went back to back with Lingg at the Winter Edition.'],
    links: { instagram: 'https://www.instagram.com/itsdonnystar/' },
  },
  {
    slug: 'castimir',
    name: 'Castimir',
    genres: ['UKG', 'Jungle'],
    basedIn: 'Whistler, BC',
    resident: false,
    shortBio: 'UKG and jungle.',
    bio: ['Castimir played both summer parties.'],
    links: { instagram: 'https://www.instagram.com/castimir80/' },
  },
  {
    slug: 'tatsu',
    name: 'Tatsu',
    genres: ['Drum & Bass'],
    basedIn: 'Whistler, BC',
    resident: false,
    shortBio: 'Drum and bass.',
    bio: ['Tatsu brought the drum and bass to Vol 2.0.'],
    links: { instagram: 'https://www.instagram.com/tatsudnb/' },
  },
  {
    slug: 'tongko',
    name: 'Tongko',
    genres: [],
    basedIn: 'Whistler, BC',
    resident: false,
    shortBio: 'On the bill at Ullr All Night.',
    bio: ['Tongko played the first summer weekend and Ullr All Night at Maxx Fish.'],
    links: { instagram: 'https://www.instagram.com/_tongko/' },
  },
  {
    slug: 'kln',
    name: 'KLN',
    genres: ['Melodic House', 'Techno'],
    basedIn: 'Whistler, BC',
    resident: false,
    shortBio: 'Melodic house and techno.',
    bio: ['KLN played the first summer weekend and opened Meet the Momma\'s.'],
    links: { instagram: 'https://www.instagram.com/d.j.kln/' },
  },
  {
    slug: 'missy-milk',
    name: 'Missy Milk',
    genres: ['Psytrance'],
    basedIn: 'Whistler, BC',
    resident: false,
    shortBio: 'Psytrance.',
    bio: ['Missy Milk played the first summer weekend and the midnight set at Meet the Momma\'s.'],
    links: { instagram: 'https://www.instagram.com/missymilk__/' },
  },
]

/** Sample venues. Events name one of these; anything else (e.g. 'TBA') gets no venue. */
export const SAMPLE_VENUES = [
  { name: 'Après Après', address: '102-4204 Village Square', capacity: 300 },
  { name: 'The GLC', address: '4290 Mountain Square', capacity: 300 },
  { name: 'Garfinkel’s', address: '1-4308 Main Street', capacity: 500 },
  { name: 'Maxx Fish', address: '4232 Village Stroll', capacity: 350 },
  { name: 'Buffalo Bills', address: '4122 Village Green', capacity: 400 },
  { name: 'Village Square', address: 'Village Stroll', capacity: 800 },
  { name: 'Olympic Plaza', address: '4365 Blackcomb Way', capacity: 2000 },
]
export type SampleEvent = {
  slug: string
  title: string
  category: Category
  date: string
  endDate: string
  venue: string
  summary: string
  description: string[]
  image: string
  djs: string[]
  lineup: string[]
  featured: boolean
  ticketUrl?: string
  status: 'published' | 'draft'
  /** Upcoming events with tiers sell through the site; past ones have sales history. */
  tiers: SampleTier[]
}

export type SampleTier = { name: string; price: number; capacity: number; sortOrder: number; description?: string }

/** 10pm in Whistler (05:00 UTC the next day), `days` from now. BC stays on UTC-7 all year since 2026. */
export function nightOf(now: Date, days: number, hourUtc = 5) {
  const d = new Date(now)
  d.setUTCHours(hourUtc, 0, 0, 0)
  d.setUTCDate(d.getUTCDate() + days + 1)
  return d
}

/** The $10 early bird is on the posters; the later prices are made up. */
const DEFAULT_TIERS: SampleTier[] = [
  { name: 'Early bird', price: 10, capacity: 60, sortOrder: 1, description: 'Limited, first come first served' },
  { name: 'Second release', price: 15, capacity: 120, sortOrder: 2 },
  { name: 'Final release', price: 20, capacity: 120, sortOrder: 3 },
]

type RealEvent = Pick<SampleEvent, 'title' | 'category' | 'date' | 'endDate' | 'venue' | 'summary' | 'image' | 'djs'> & {
  about: string
  lineup?: string[]
  tiers?: SampleTier[]
}

/** Real nights from the posters on Instagram, oldest first. Dates are Whistler time. */
export const REAL_EVENTS: RealEvent[] = [
  {
    title: 'The Cirque Vol 1',
    category: 'festival',
    date: '2026-06-12T20:00:00-07:00',
    endDate: '2026-06-14T20:00:00-07:00',
    venue: 'TBA',
    summary: 'A whole weekend out in the bush with 19 DJs. Techno, garage, hard house, trance, DnB and more.',
    about: 'The first one: 19 DJs over a full weekend, 12 to 14 June.',
    image: 'bigtop-1.jpg',
    djs: ['4shore', 'suski', 'white-chocolate', 'eeda', '50cal', 'jallen', 'lingg', 'castimir', 'tongko', 'kln', 'missy-milk'],
    lineup: ['Booj', 'C.Love', 'DJ Knackers', 'E-Zak', 'Glaes', 'Milkman', 'Willy.mp3', 'How-Z'],
  },
  {
    title: 'The Cirque Fundraiser',
    category: 'club-nights',
    date: '2026-09-04T22:00:00-07:00',
    endDate: '2026-09-05T02:00:00-07:00',
    venue: 'Après Après',
    summary: 'Garage, drum and bass, techno, hard groove and more at Après Après.',
    about: 'Set times: White Chocolate 10pm, Suski 11pm, 50Cal b2b Eeda midnight, 4Shore 1am to close.',
    image: 'crowd-2.jpg',
    djs: ['white-chocolate', 'suski', '50cal', 'eeda', '4shore'],
  },
  {
    title: 'The Cirque Vol 2.0',
    category: 'events',
    date: '2026-09-11T22:00:00-07:00',
    endDate: '2026-09-12T04:00:00-07:00',
    venue: 'TBA',
    summary: 'The final doof of the summer, at a brand new secret spot. Location shared on the day.',
    about: 'Ten local DJs at a new outdoor site for the last party of the summer.',
    image: 'bigtop-2.jpg',
    djs: ['eeda', 'castimir', 'donny-star', 'jallen', 'lingg', 'suski', 'tatsu', 'white-chocolate', '4shore', '50cal'],
  },
  {
    title: 'The Cirque: Winter Edition',
    category: 'club-nights',
    date: '2026-11-13T22:00:00-07:00',
    endDate: '2026-11-14T02:00:00-07:00',
    venue: 'Après Après',
    summary: 'The winter series kicks off on Friday the 13th. Techno, breaks, garage, bassline and trance.',
    about: '4Shore, Suski, Jallen b2b White Chocolate and Donny Star b2b Lingg.',
    image: 'crowd-5.jpg',
    djs: ['4shore', 'suski', 'jallen', 'white-chocolate', 'donny-star', 'lingg'],
    tiers: DEFAULT_TIERS,
  },
  {
    title: 'Ullr All Night',
    category: 'promotions',
    date: '2026-12-03T22:00:00-07:00',
    endDate: '2026-12-04T02:00:00-07:00',
    venue: 'Maxx Fish',
    summary: 'The unoFISHal Ullr after party at Maxx Fish. Fast, bouncy and a whole lot of fun.',
    about: '4Shore, Suski, Tongko and White Chocolate.',
    image: 'crowd-3.jpg',
    djs: ['4shore', 'suski', 'tongko', 'white-chocolate'],
    tiers: DEFAULT_TIERS,
  },
  {
    title: "Meet the Momma's",
    category: 'club-nights',
    date: '2026-12-11T22:00:00-07:00',
    endDate: '2026-12-12T02:00:00-07:00',
    venue: 'Après Après',
    summary: 'Four of the best selectors in town take over Après Après.',
    about: 'Set times: KLN 10pm, 50Cal 11pm, Missy Milk midnight, Eeda 1am.',
    image: 'crowd-4.jpg',
    djs: ['kln', '50cal', 'missy-milk', 'eeda'],
    tiers: DEFAULT_TIERS,
  },
  {
    title: "New Year's Eve at the GLC",
    category: 'promotions',
    date: '2026-12-31T22:00:00-07:00',
    endDate: '2027-01-01T03:00:00-07:00',
    venue: 'The GLC',
    summary: 'The Cirque brings the bush to the GLC. Think bright, colourful, glitter and glam. DnB to UKG into 2027.',
    about: 'Dress for the bush and arrive early. Doors at 10pm.',
    image: 'crowd-6.jpg',
    // The poster names nobody; these are the DJs tagged in the post.
    djs: ['4shore', '50cal', 'eeda', 'tatsu'],
    tiers: [
      { name: 'Locals', price: 40, capacity: 100, sortOrder: 1, description: 'For Whistler locals' },
      { name: 'General', price: 50, capacity: 200, sortOrder: 2 },
    ],
  },
]

const UPCOMING_VENUES = ['Après Après', 'Maxx Fish', 'The GLC', 'Buffalo Bills', 'Garfinkel’s']

/**
 * The real events, then made-up nights every second Friday so there are always `upcoming` events
 * to show (Instagram only has the next one), plus one draft. The next three are featured; the
 * last three past events and the next four have tickets on the site.
 */
export function buildEvents(now: Date, { upcoming = 8 } = {}): SampleEvent[] {
  const rnd = random(2027)
  const note = 'Sample event created by the dev seed. Edit or delete it in the admin under Events.'
  const events: SampleEvent[] = REAL_EVENTS.map(({ about, lineup = [], tiers = [], ...e }) => ({
    ...e,
    slug: `${SAMPLE_PREFIX}${slugify(e.title)}`,
    date: new Date(e.date).toISOString(),
    endDate: new Date(e.endDate).toISOString(),
    description: [about, note],
    lineup,
    featured: false,
    status: 'published',
    tiers: tiers.map((t) => ({ ...t })),
  }))

  // The first placeholder is the Friday at least 12 days after today and the last real event.
  const lastReal = new Date(events[events.length - 1].date)
  const first = nightOf(lastReal > now ? lastReal : now, lastReal > now ? 11 : 12)
  // 05:00 UTC on a Saturday is Friday night in Whistler.
  while (first.getUTCDay() !== 6) first.setUTCDate(first.getUTCDate() + 1)
  const isUpcoming = (e: { date: string }) => new Date(e.date) > now
  const placeholders = upcoming - events.filter(isUpcoming).length
  for (let i = 0; i < placeholders; i++) {
    const start = new Date(first.getTime() + i * 14 * 86_400_000)
    const venue = UPCOMING_VENUES[i % UPCOMING_VENUES.length]
    const day = start.toLocaleString('en-CA', { month: 'long', day: 'numeric', timeZone: 'America/Vancouver' })
    const title = `The Cirque at ${venue.replace(/^The /, 'the ')} · ${day}`
    const djs = Array.from({ length: 4 }, (_, n) => SAMPLE_DJS[(i * 4 + n) % SAMPLE_DJS.length])
    events.push({
      slug: `${SAMPLE_PREFIX}${slugify(title)}`,
      title,
      category: i % 3 === 1 ? 'promotions' : 'club-nights',
      date: start.toISOString(),
      endDate: new Date(start.getTime() + 4 * 3600_000).toISOString(),
      venue,
      summary: `${djs.map((d) => d.name).join(', ')} at ${venue}. Doors at 10pm.`,
      description: [`The Cirque is back at ${venue}. A made-up night to fill the calendar.`, note],
      image: `crowd-${rnd.int(1, 8)}.jpg`,
      djs: djs.map((d) => d.slug),
      lineup: [],
      featured: false,
      status: 'published',
      tiers: DEFAULT_TIERS.map((t) => ({ ...t })),
    })
  }

  const past = events.filter((e) => !isUpcoming(e))
  for (const e of past.slice(0, -3)) e.tiers = []
  events.filter(isUpcoming).forEach((e, i) => {
    e.featured = i < 3
    // Events not sold on the site link out, like the old RA links did.
    if (i >= 4) {
      e.tiers = []
      e.ticketUrl = 'https://example.com/tickets'
    }
  })

  const draftDate = nightOf(now, 120)
  events.push({
    slug: 'sample-secret-draft',
    title: 'Secret Headliner (draft)',
    category: 'promotions',
    date: draftDate.toISOString(),
    endDate: new Date(draftDate.getTime() + 5 * 3600_000).toISOString(),
    venue: 'TBA',
    summary: 'Not announced yet. Only admins can see this draft.',
    description: ['A draft event, hidden from the public site.'],
    image: 'crowd-6.jpg',
    djs: [],
    lineup: [],
    featured: false,
    status: 'draft',
    tiers: [],
  })
  return events
}

export type SampleGallery = { eventSlug: string; photographer: string; photos: { image: string; caption?: string }[] }

/**
 * Galleries for past events, by the site's own rule: an event gets its gallery a few hours after it
 * ends, not straight away. The newest gets 30 photos so the gallery page shows paging.
 */
export function buildGalleries(events: SampleEvent[], now: Date): SampleGallery[] {
  const rnd = random(99)
  const crowd = SAMPLE_IMAGES.filter((i) => /^(crowd|bigtop|dj)-/.test(i.file)).map((i) => i.file)
  const past = events.filter((e) => e.status === 'published' && hasEnded(e, now)).reverse()
  // Leave the oldest past event with an empty gallery, as a real one looks before photos go in.
  return past.slice(0, -1).map((e, i) => ({
    eventSlug: e.slug,
    photographer: rnd.pick(['Big Top Photo', 'Sam Shutter', 'Flash Circus']),
    photos: Array.from({ length: i === 0 ? 30 : rnd.int(6, 16) }, (_, n) => ({
      image: crowd[(n + i) % crowd.length],
      caption: rnd.next() < 0.3 ? rnd.pick(['Peak time', 'Hands up', 'Confetti drop', 'The closing track']) : undefined,
    })),
  }))
}

const FIRST = ['Alex', 'Sam', 'Jordan', 'Taylor', 'Riley', 'Casey', 'Morgan', 'Jamie', 'Avery', 'Quinn', 'Drew', 'Skyler', 'Robin', 'Charlie', 'Emerson', 'Hayden']
const LAST = ['Nguyen', 'Smith', 'Tremblay', 'Martin', 'Roy', 'Wilson', 'Patel', 'Lee', 'Brown', 'Singh', 'Gagnon', 'Campbell', 'Chen', 'Kowalski']

export type SampleOrder = {
  eventSlug: string
  buyerName: string
  buyerEmail: string
  status: 'paid' | 'refunded' | 'comp'
  items: { tier: string; quantity: number; unitPrice: number }[]
  promoCode?: string
  subtotal: number
  discount: number
  bookingFee: number
  gst: number
  total: number
  processingFee: number
  refundedAmount: number
  paidAt: string
  refundedAt?: string
  tickets: { tier: string; holderName: string; status: 'valid' | 'checked-in' | 'void'; checkedInAt?: string }[]
}

export const SAMPLE_PROMO_CODES = [
  { code: 'SAMPLE10', discountType: 'percent' as const, amount: 10, notes: 'Sample: 10% off for the mailing list' },
  { code: 'SAMPLEGUEST', discountType: 'percent' as const, amount: 100, notes: 'Sample: DJ guest list' },
]

export const SAMPLE_BOOKING_FEE = 1.5

const cents = (dollars: number) => Math.round(dollars * 100)
const dollars = (c: number) => c / 100

/**
 * Ticket orders for every event with tiers: past events sold well and people were checked in;
 * upcoming ones are part sold. A few orders use promo codes, a few are refunded or comps.
 */
export function buildOrders(events: SampleEvent[], now: Date): SampleOrder[] {
  const rnd = random(7)
  const orders: SampleOrder[] = []
  let person = 0
  for (const e of events.filter((ev) => ev.tiers.length)) {
    const isPast = new Date(e.date) < now
    const count = isPast ? 25 : 10
    const sold: Record<string, number> = {}
    for (let k = 0; k < count; k++) {
      const first = FIRST[person % FIRST.length]
      const last = LAST[Math.floor(person / FIRST.length) % LAST.length]
      person++
      const buyerName = `${first} ${last}`
      const buyerEmail = `sample-${first}.${last}.${person}@${SAMPLE_EMAIL_DOMAIN}`.toLowerCase()
      // Earlier buyers got cheaper tiers, as tiers sell out in order.
      const tier = e.tiers[Math.min(e.tiers.length - 1, Math.floor((k / count) * e.tiers.length))]
      const quantity = Math.min(rnd.int(1, 4), tier.capacity - (sold[tier.name] ?? 0))
      if (quantity <= 0) continue
      sold[tier.name] = (sold[tier.name] ?? 0) + quantity
      const roll = rnd.next()
      const status: SampleOrder['status'] = roll < 0.06 ? 'comp' : roll < 0.12 ? 'refunded' : 'paid'
      const promo = status === 'paid' && rnd.next() < 0.15 ? SAMPLE_PROMO_CODES[0] : status === 'comp' ? SAMPLE_PROMO_CODES[1] : undefined
      const totals =
        status === 'comp'
          ? { subtotal: 0, discount: 0, bookingFee: 0, gst: 0, total: 0 }
          : computeTotals(
              [{ tierId: tier.name, name: tier.name, unitPrice: cents(tier.price), quantity }],
              promo ? { discountType: promo.discountType, amount: promo.amount } : null,
              { bookingFeePerTicket: cents(SAMPLE_BOOKING_FEE), gstEnabled: false, gstRate: 5 },
            )
      // Square's online rate: 2.9% + 30c.
      const processingFee = totals.total > 0 ? Math.round(totals.total * 0.029) + 30 : 0
      const daysBefore = rnd.int(1, 28)
      const paidAt = new Date(Math.min(new Date(e.date).getTime() - daysBefore * 86_400_000, now.getTime() - 3600_000))
      const refundedAt = status === 'refunded' ? new Date(Math.min(paidAt.getTime() + 2 * 86_400_000, now.getTime() - 60_000)) : undefined
      orders.push({
        eventSlug: e.slug,
        buyerName,
        buyerEmail,
        status,
        items: [{ tier: tier.name, quantity, unitPrice: status === 'comp' ? 0 : tier.price }],
        promoCode: promo?.code,
        subtotal: dollars(totals.subtotal),
        discount: dollars(totals.discount),
        bookingFee: dollars(totals.bookingFee),
        gst: dollars(totals.gst),
        total: dollars(totals.total),
        processingFee: dollars(processingFee),
        refundedAmount: status === 'refunded' ? dollars(totals.total) : 0,
        paidAt: paidAt.toISOString(),
        refundedAt: refundedAt?.toISOString(),
        tickets: Array.from({ length: quantity }, (_, t) => {
          const ticketStatus = status === 'refunded' ? 'void' : isPast && rnd.next() < 0.88 ? 'checked-in' : 'valid'
          return {
            tier: tier.name,
            holderName: t === 0 ? buyerName : `${rnd.pick(FIRST)} ${rnd.pick(LAST)}`,
            status: ticketStatus,
            checkedInAt:
              ticketStatus === 'checked-in' ? new Date(new Date(e.date).getTime() + rnd.int(0, 180) * 60_000).toISOString() : undefined,
          }
        }),
      })
    }
  }
  return orders
}

export type SampleLedgerEntry = {
  eventSlug: string
  type: 'income' | 'expense'
  category: string
  description: string
  amount: number
  party?: string
  date: string
}

/** Costs and door/bar income for each past event that sold tickets. */
export function buildLedger(events: SampleEvent[], now: Date): SampleLedgerEntry[] {
  const rnd = random(31)
  const out: SampleLedgerEntry[] = []
  for (const e of events.filter((ev) => ev.tiers.length && new Date(ev.date) < now)) {
    const day = (offset: number) => new Date(new Date(e.date).getTime() + offset * 86_400_000).toISOString()
    out.push(
      { eventSlug: e.slug, type: 'expense', category: 'artists', description: `DJ fees, ${e.title}`, amount: rnd.int(8, 15) * 100, party: 'Artists', date: day(1) },
      { eventSlug: e.slug, type: 'expense', category: 'venue', description: `Venue hire, ${e.title}`, amount: rnd.int(6, 12) * 100, party: e.venue, date: day(-7) },
      { eventSlug: e.slug, type: 'expense', category: 'production', description: 'Lights and sound', amount: rnd.int(3, 8) * 100, party: 'Big Top Audio', date: day(-2) },
      { eventSlug: e.slug, type: 'expense', category: 'marketing', description: 'Instagram ads', amount: rnd.int(5, 20) * 10, party: 'Meta', date: day(-14) },
      { eventSlug: e.slug, type: 'expense', category: 'staff', description: 'Door staff and security', amount: rnd.int(4, 7) * 100, party: 'Peak Security', date: day(1) },
      { eventSlug: e.slug, type: 'income', category: 'door-sales', description: 'Door sales on the Square reader', amount: rnd.int(30, 90) * 10, date: day(0) },
      { eventSlug: e.slug, type: 'income', category: 'bar-merch', description: 'Merch table', amount: rnd.int(10, 40) * 10, date: day(0) },
    )
  }
  return out
}

const stockOf = (quantities: Partial<Record<MerchSize, number>>) =>
  Object.entries(quantities).map(([size, quantity]) => ({ size: size as MerchSize, quantity: quantity! }))

/** The first three can be bought on the site; XL Big Top tees are sold out. */
export const SAMPLE_MERCH = [
  { name: 'Big Top Tee', price: 40, sizes: ['S', 'M', 'L', 'XL'], stock: stockOf({ S: 8, M: 12, L: 10, XL: 0 }), image: 'merch-1.jpg', description: 'Red and cream big top on heavyweight cotton.', available: true },
  { name: 'The Cirque Toque', price: 30, sizes: ['One size'], stock: stockOf({ 'One size': 20 }), image: 'merch-2.jpg', description: 'Keeps your ears warm on the walk home.', available: true },
  { name: 'Ringmaster Tee', price: 45, sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'], stock: stockOf({ XS: 2, S: 4, M: 6, L: 6, XL: 4, XXL: 2 }), image: 'merch-3.jpg', description: 'Limited run, sepia print.', available: true },
  { name: 'Festival Tote', price: 25, sizes: ['One size'], stock: [], image: 'merch-2.jpg', description: 'Sold out, back next summer.', available: false },
] as const

/** Newsletter signups, all sample-…@example.com. */
export function buildSubscribers(count = 40) {
  return Array.from({ length: count }, (_, i) => {
    const first = FIRST[i % FIRST.length]
    const last = LAST[(i * 3) % LAST.length]
    return {
      email: `sample-fan-${i + 1}@${SAMPLE_EMAIL_DOMAIN}`,
      name: i % 4 === 0 ? undefined : `${first} ${last}`,
      source: (['homepage', 'signup-page', 'homepage', 'admin'] as const)[i % 4],
    }
  })
}

/** The whole sample set for a given moment. */
export function buildSampleData(now = new Date()) {
  const events = buildEvents(now)
  return {
    images: SAMPLE_IMAGES,
    djs: SAMPLE_DJS,
    events,
    galleries: buildGalleries(events, now),
    promoCodes: SAMPLE_PROMO_CODES,
    orders: buildOrders(events, now),
    ledger: buildLedger(events, now),
    merch: SAMPLE_MERCH,
    subscribers: buildSubscribers(),
  }
}
