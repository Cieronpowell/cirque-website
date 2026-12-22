/**
 * Sample content for the dev site: DJs, a season of events either side of today, galleries,
 * ticket sales, accounting entries, merch and newsletter signups.
 *
 * Everything here is plain data built from a fixed random seed and a "now", so the unit tests can
 * check it without a database. `index.ts` writes it to Payload.
 */
import type { MerchSize } from '../../lib/merch/sizes'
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
  { file: 'crowd-1.jpg', alt: 'Hands up under the lasers at the GLC', djs: ['ringmaster'] },
  { file: 'crowd-2.jpg', alt: 'Blue beams over a packed floor', djs: ['velvet-rope'] },
  { file: 'crowd-3.jpg', alt: 'Peak time at the Cirque club night', djs: ['ringmaster', 'tightrope'] },
  { file: 'crowd-4.jpg', alt: 'Purple haze and a full room', djs: ['lion-tamer'] },
  { file: 'crowd-5.jpg', alt: 'Strobes at the stroke of midnight', djs: ['tightrope'] },
  { file: 'crowd-6.jpg', alt: 'Confetti over the crowd', djs: [] },
  { file: 'crowd-7.jpg', alt: 'Spotlights sweep the dance floor', djs: ['fire-breather'] },
  { file: 'crowd-8.jpg', alt: 'Last track of the night', djs: ['ringmaster'] },
  { file: 'bigtop-1.jpg', alt: 'The big top lit up at the Summer Series', djs: ['velvet-rope', 'lion-tamer'] },
  { file: 'bigtop-2.jpg', alt: 'Crowd outside the big top at dusk', djs: [] },
  { file: 'dj-1.jpg', alt: 'Ringmaster behind the decks', djs: ['ringmaster'] },
  { file: 'dj-2.jpg', alt: 'Tightrope in the booth', djs: ['tightrope'] },
  { file: 'dj-3.jpg', alt: 'Velvet Rope mid-mix', djs: ['velvet-rope'] },
  { file: 'dj-4.jpg', alt: 'Lion Tamer on the decks', djs: ['lion-tamer'] },
  { file: 'dj-5.jpg', alt: 'Fire Breather in the spotlight', djs: ['fire-breather'] },
  { file: 'dj-6.jpg', alt: 'Trapeze warming up the room', djs: ['trapeze'] },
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

export const SAMPLE_DJS: SampleDJ[] = [
  {
    slug: 'ringmaster',
    name: 'Ringmaster',
    genres: ['House', 'Tech House'],
    basedIn: 'Whistler, BC',
    resident: true,
    shortBio: 'Founding resident at the Cirque. Rolling grooves from warm-up to lights on.',
    bio: [
      'Ringmaster has held down the Cirque booth since the very first night in a Whistler basement.',
      'Expect long blends, deep basslines and the odd disco curveball.',
    ],
    photo: 'dj-1.jpg',
    links: { instagram: 'https://instagram.com/sample-ringmaster', soundcloud: 'https://soundcloud.com/sample-ringmaster' },
  },
  {
    slug: 'tightrope',
    name: 'Tightrope',
    genres: ['Disco', 'House'],
    basedIn: 'Squamish, BC',
    resident: true,
    shortBio: 'Walks the line between disco edits and peak-time house.',
    bio: ['A crate digger with a soft spot for 70s strings and 90s piano house.'],
    photo: 'dj-2.jpg',
    links: { instagram: 'https://instagram.com/sample-tightrope', spotify: 'https://open.spotify.com/artist/sample-tightrope' },
  },
  {
    slug: 'velvet-rope',
    name: 'Velvet Rope',
    genres: ['Techno', 'Minimal'],
    basedIn: 'Vancouver, BC',
    resident: true,
    shortBio: 'Hypnotic, stripped-back techno for the after hours.',
    bio: ['Velvet Rope runs a monthly warehouse series in Vancouver and brings the dark room to the Cirque.'],
    photo: 'dj-3.jpg',
    links: { soundcloud: 'https://soundcloud.com/sample-velvet-rope', residentAdvisor: 'https://ra.co/dj/sample-velvet-rope' },
  },
  {
    slug: 'lion-tamer',
    name: 'Lion Tamer',
    genres: ['Drum & Bass', 'Jungle'],
    basedIn: 'Whistler, BC',
    resident: true,
    shortBio: 'Rolling liquid to full-throttle jungle.',
    bio: ['Lion Tamer closes the big nights. Bring water.'],
    photo: 'dj-4.jpg',
    links: { instagram: 'https://instagram.com/sample-lion-tamer' },
  },
  {
    slug: 'fire-breather',
    name: 'Fire Breather',
    genres: ['Afro House', 'Organic House'],
    basedIn: 'Montreal, QC',
    resident: false,
    shortBio: 'Percussive, sunlit afro house from Montreal.',
    bio: ['A regular guest who never fails to fill the floor.'],
    photo: 'dj-5.jpg',
    links: { instagram: 'https://instagram.com/sample-fire-breather', soundcloud: 'https://soundcloud.com/sample-fire-breather' },
  },
  {
    slug: 'trapeze',
    name: 'Trapeze',
    genres: ['Breaks', 'UK Garage'],
    basedIn: 'London, UK',
    resident: false,
    shortBio: 'Two-step and breaks, straight from London.',
    bio: ['Trapeze tours the west coast every winter.'],
    photo: 'dj-6.jpg',
    links: { spotify: 'https://open.spotify.com/artist/sample-trapeze' },
  },
  {
    slug: 'juggler',
    name: 'The Juggler',
    genres: ['Electro', 'Acid'],
    basedIn: 'Calgary, AB',
    resident: false,
    shortBio: 'Squelchy acid lines and electro workouts.',
    bio: ['Three decks, no rules.'],
    links: { soundcloud: 'https://soundcloud.com/sample-juggler' },
  },
  {
    slug: 'contortionist',
    name: 'Contortionist',
    genres: ['Deep House'],
    basedIn: 'Whistler, BC',
    resident: false,
    shortBio: 'Deep, dubby house for sunset sets.',
    bio: ['Local favourite for the Summer Series opening slot.'],
    links: { instagram: 'https://instagram.com/sample-contortionist' },
  },
  {
    slug: 'strongman',
    name: 'Strongman',
    genres: ['Hard Techno', 'Trance'],
    basedIn: 'Berlin, DE',
    resident: false,
    shortBio: 'Fast, hard and euphoric.',
    bio: ['Strongman plays the Cirque once a year and it is always loud.'],
    links: { residentAdvisor: 'https://ra.co/dj/sample-strongman' },
  },
  {
    slug: 'mime',
    name: 'Mime',
    genres: ['Ambient', 'Downtempo'],
    basedIn: 'Pemberton, BC',
    resident: false,
    shortBio: 'Says nothing, plays beautifully. Chill-out room specialist.',
    bio: ['Mime looks after the chill-out tent at every festival.'],
    links: {},
  },
]

const OTHER_ARTISTS = ['MC Calliope', 'Stilt Walkers Crew', 'DJ Popcorn', 'The Sideshow Band', 'Clown Prince', 'Sword Swallower']
/** Sample venues. Events name one of these; anything else (e.g. 'TBA') gets no venue. */
export const SAMPLE_VENUES = [
  { name: 'The GLC', address: '4290 Mountain Square', capacity: 300 },
  { name: 'Garfinkel’s', address: '1-4308 Main Street', capacity: 500 },
  { name: 'Maxx Fish', address: '4232 Village Stroll', capacity: 350 },
  { name: 'Buffalo Bills', address: '4122 Village Green', capacity: 400 },
  { name: 'Village Square', address: 'Village Stroll', capacity: 800 },
  { name: 'Olympic Plaza', address: '4365 Blackcomb Way', capacity: 2000 },
]
const VENUES = SAMPLE_VENUES.map((v) => v.name)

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

const EVENT_TITLES: Record<Category, string[]> = {
  'club-nights': ['The Cirque Club Night', 'Midnight Circus', 'Under the Big Top', 'Lights Out', 'Disco Inferno'],
  festival: ['Summer Series Opening', 'Summer Series: Sunset Sessions', 'The Cirque Weekender'],
  promotions: ['Guest DJ Takeover', 'The Cirque Presents', 'Headliner Night'],
  events: ['Pop Up on the Plaza', 'Après Pop Up', 'Secret Location Pop Up'],
}

/** 10pm Whistler time (06:00 UTC the next day, ignoring daylight saving), `days` from now. */
export function nightOf(now: Date, days: number, hourUtc = 6) {
  const d = new Date(now)
  d.setUTCHours(hourUtc, 0, 0, 0)
  d.setUTCDate(d.getUTCDate() + days + 1)
  return d
}


const DEFAULT_TIERS: SampleTier[] = [
  { name: 'Early bird', price: 20, capacity: 60, sortOrder: 1, description: 'Limited, first come first served' },
  { name: 'Tier 1', price: 30, capacity: 120, sortOrder: 2 },
  { name: 'Tier 2', price: 40, capacity: 120, sortOrder: 3 },
]

/**
 * A season of events: `past` events over the last months and `upcoming` ones over the next,
 * roughly every 10 days, plus one draft. The first three upcoming are featured.
 */
export function buildEvents(now: Date, { past = 10, upcoming = 8 } = {}): SampleEvent[] {
  const rnd = random(2027)
  const categories: Category[] = ['club-nights', 'club-nights', 'promotions', 'festival', 'club-nights', 'events']
  const used = new Set<string>()
  const events: SampleEvent[] = []
  const offsets = [
    ...Array.from({ length: past }, (_, i) => -(past - i) * 10 - 2),
    ...Array.from({ length: upcoming }, (_, i) => 5 + i * 10),
  ]
  offsets.forEach((offset, i) => {
    const category = categories[i % categories.length]
    const start = nightOf(now, offset, category === 'festival' ? 23 : 6)
    const end = new Date(start.getTime() + (category === 'festival' ? 8 : 5) * 3600_000)
    const base = rnd.pick(EVENT_TITLES[category])
    const month = start.toLocaleString('en-CA', { month: 'long', timeZone: 'America/Vancouver' })
    let title = `${base} · ${month}`
    let n = 2
    while (used.has(slugify(title))) title = `${base} · ${month} ${n++}`
    used.add(slugify(title))
    const djs = Array.from(new Set([rnd.pick(SAMPLE_DJS.slice(0, 4)).slug, rnd.pick(SAMPLE_DJS).slug, rnd.pick(SAMPLE_DJS).slug]))
    const isUpcoming = offset > 0
    const upcomingIndex = isUpcoming ? i - past : -1
    const venue = category === 'events' ? rnd.pick(VENUES.slice(4)) : category === 'festival' ? 'Olympic Plaza' : rnd.pick(VENUES.slice(0, 4))
    const ticketed = upcomingIndex >= 0 ? upcomingIndex < 4 : i >= past - 3
    events.push({
      slug: `${SAMPLE_PREFIX}${slugify(title)}`,
      title,
      category,
      date: start.toISOString(),
      endDate: end.toISOString(),
      venue,
      summary: `${base} at ${venue}. ${rnd.pick(['House and techno till late.', 'Bring your dancing shoes.', 'Circus acts, confetti and big tunes.', 'Doors at 10pm, no re-entry.'])}`,
      description: [
        `The Cirque is back at ${venue} for ${base}.`,
        'Sample event created by the dev seed. Edit or delete it in the admin under Events.',
      ],
      image: category === 'festival' ? rnd.pick(['bigtop-1.jpg', 'bigtop-2.jpg']) : `crowd-${rnd.int(1, 8)}.jpg`,
      djs,
      lineup: rnd.next() < 0.6 ? [rnd.pick(OTHER_ARTISTS)] : [],
      featured: upcomingIndex >= 0 && upcomingIndex < 3,
      // Events not sold on the site link out, like the old RA links did.
      ticketUrl: !ticketed && isUpcoming ? 'https://example.com/tickets' : undefined,
      status: 'published',
      tiers: ticketed ? DEFAULT_TIERS.map((t) => ({ ...t })) : [],
    })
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
    djs: ['strongman'],
    lineup: [],
    featured: false,
    status: 'draft',
    tiers: [],
  })
  return events
}

export type SampleGallery = { eventSlug: string; photographer: string; photos: { image: string; caption?: string }[] }

/** Galleries for past events. The newest gets 30 photos so the gallery page shows paging. */
export function buildGalleries(events: SampleEvent[], now: Date): SampleGallery[] {
  const rnd = random(99)
  const crowd = SAMPLE_IMAGES.filter((i) => /^(crowd|bigtop|dj)-/.test(i.file)).map((i) => i.file)
  const past = events.filter((e) => e.status === 'published' && new Date(e.endDate) < now).reverse()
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
