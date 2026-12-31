import { getPayload } from 'payload'

import { defaultCategories, defaultInstagram, defaultRides } from '../../src/lib/defaults.js'
import config from '../../src/payload.config.js'

export const E2E_TAG = 'e2e'
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString()

export const e2eEvents = [
  { title: 'E2E Club Night', slug: 'e2e-club-night', date: inDays(10), category: 'club-nights' as const, venue: 'e2e-glc' },
  { title: 'E2E Festival', slug: 'e2e-festival', date: inDays(20), category: 'festival' as const, venue: null },
  { title: 'E2E Pop Up', slug: 'e2e-pop-up', date: inDays(30), category: 'events' as const, venue: 'e2e-village-square' },
]

/** Venues the events above use, by slug. Team notes are there to check they never reach the site. */
export const e2eVenues = [
  {
    name: 'E2E The GLC',
    slug: 'e2e-glc',
    address: '4290 Mountain Square',
    city: 'Whistler, BC',
    capacity: 300,
    teamNotes: { contact: 'E2E secret contact', curfew: '2am' },
  },
  { name: 'E2E Village Square', slug: 'e2e-village-square', city: 'Whistler, BC' },
]

export const e2ePastEvent = { title: 'E2E Past Show', slug: 'e2e-past-show' }
/** With the gallery photo, one more than a page (24), so photos span two pages. */
export const e2eExtraPhotos = 24
export const e2ePhoto = { alt: 'E2E Tightrope on the decks', caption: 'E2E peak time' }

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAABAAAAAMCAIAAADkharWAAAAF0lEQVR4nGM8KCTPQApgIkn1qIYRpAEASJABCsbuhFkAAAAASUVORK5CYII=',
  'base64',
)

export const e2eDJs = [
  {
    name: 'E2E Tightrope',
    slug: 'e2e-tightrope',
    genres: ['House', 'Disco'],
    basedIn: 'Whistler, BC',
    resident: true,
    shortBio: 'Walks the line between disco and house.',
    links: { instagram: 'https://instagram.com/e2e-tightrope', soundcloud: 'https://soundcloud.com/e2e-tightrope' },
  },
  { name: 'E2E Zz Juggler', slug: 'e2e-zz-juggler', genres: ['Drum & Bass'], resident: false },
]

/**
 * Creates two DJs, three upcoming published events (the first with a DJ on its lineup), a past
 * event that DJ played with a photo of them in its gallery, and a hidden draft.
 */
export async function seedContent() {
  const payload = await getPayload({ config })
  await cleanupContent()
  const venueIds = new Map<string, number>()
  for (const v of e2eVenues) {
    venueIds.set(v.slug, (await payload.create({ collection: 'venues', data: v })).id)
  }
  const djIds: number[] = []
  for (const dj of e2eDJs) {
    djIds.push((await payload.create({ collection: 'djs', data: dj })).id)
  }
  for (const [i, e] of e2eEvents.entries()) {
    await payload.create({
      collection: 'events',
      data: {
        ...e,
        venue: e.venue ? venueIds.get(e.venue) : null,
        city: 'Whistler, BC',
        summary: `${E2E_TAG} summary`,
        ticketUrl: 'https://example.com/tickets',
        djs: i === 0 ? [djIds[0]] : [],
        lineup: [{ name: 'DJ Ringmaster' }],
        _status: 'published',
      },
    })
  }
  const past = await payload.create({
    collection: 'events',
    data: { ...e2ePastEvent, date: inDays(-30), category: 'club-nights', venue: venueIds.get('e2e-glc'), djs: [djIds[0]], _status: 'published' },
  })
  // Older filler photos, so the profile has two pages of photos and the gallery one is newest.
  for (let n = 0; n < e2eExtraPhotos; n++) {
    await payload.create({
      collection: 'media',
      data: { alt: `E2E extra photo ${n}`, djs: [djIds[0]] },
      file: { data: png, mimetype: 'image/png', name: `e2e-extra-${n}-${Date.now()}.png`, size: png.length },
    })
  }
  const photo = await payload.create({
    collection: 'media',
    data: { alt: e2ePhoto.alt, djs: [djIds[0]] },
    file: { data: png, mimetype: 'image/png', name: `e2e-dj-photo-${Date.now()}.png`, size: png.length },
  })
  // Publishing the past event created its gallery; add the photo to it.
  await payload.update({
    collection: 'galleries',
    where: { event: { equals: past.id } },
    data: { photos: [{ image: photo.id, caption: e2ePhoto.caption }] },
  })
  await payload.create({
    collection: 'events',
    data: { title: 'E2E Secret Draft', slug: 'e2e-secret-draft', date: inDays(5), category: 'events', _status: 'draft' },
    draft: true,
  })
}

/** One published event with a DJ, a ticket tier and a cost, for the admin's linked views. */
export async function seedLinkedEvent({ dj, title }: { dj: string; title: string }) {
  const payload = await getPayload({ config })
  const djDoc = await payload.create({ collection: 'djs', data: { name: dj, slug: `e2e-${slugPart(dj)}` } })
  const event = await payload.create({
    collection: 'events',
    data: { title, slug: `e2e-${slugPart(title)}`, date: inDays(40), category: 'club-nights', djs: [djDoc.id], _status: 'published' },
  })
  await payload.create({
    collection: 'ticket-tiers',
    data: { event: event.id, name: 'E2E Early bird', price: 20, capacity: 50 },
  })
  await payload.create({
    collection: 'ledger-entries',
    data: { event: event.id, type: 'expense', category: 'venue', description: 'E2E room hire', amount: 400, date: inDays(1) },
  })
}

/** A published event with an active, limited tier and a hidden one, for the event's ticket tiers table. */
export async function seedTieredEvent(title: string) {
  const payload = await getPayload({ config })
  const event = await payload.create({
    collection: 'events',
    data: { title, slug: `e2e-${slugPart(title)}`, date: inDays(40), category: 'club-nights', _status: 'published' },
  })
  const tiers = [
    { name: 'E2E Early bird', price: 20, capacity: 60, maxPerBuyer: 2, sortOrder: 0 },
    { name: 'E2E Final release', price: 42.5, capacity: 120, active: false, sortOrder: 1 },
  ]
  for (const tier of tiers) {
    await payload.create({ collection: 'ticket-tiers', data: { event: event.id, ...tier } })
  }
  return event.id
}

/** A night that started half an hour ago and runs four hours, with two artists and tickets, to plan and run live. */
export async function seedPlannedEvent(title: string) {
  const payload = await getPayload({ config })
  const start = Date.now() - 30 * 60_000
  const event = await payload.create({
    collection: 'events',
    data: {
      title,
      slug: `e2e-${slugPart(title)}`,
      date: new Date(start).toISOString(),
      endDate: new Date(start + 4 * 3600_000).toISOString(),
      category: 'club-nights',
      lineup: [{ name: 'E2E Opener' }, { name: 'E2E Closer' }],
      _status: 'published',
    },
  })
  await payload.create({ collection: 'ticket-tiers', data: { event: event.id, name: 'E2E General', price: 20, capacity: 200 } })
  return event.id
}

/** A venue with one published event at it, for the venue's Events here list. */
export async function seedVenueEvent({ venue, title }: { venue: string; title: string }) {
  const payload = await getPayload({ config })
  const v = await payload.create({ collection: 'venues', data: { name: venue, slug: `e2e-${slugPart(venue)}` } })
  await payload.create({
    collection: 'events',
    data: { title, slug: `e2e-${slugPart(title)}`, date: inDays(45), category: 'club-nights', venue: v.id, _status: 'published' },
  })
}

/** A draft event a few hours away, so it leads the admin Home's Coming up and Needs you lists. */
export async function seedDraftTonight(title: string) {
  const payload = await getPayload({ config })
  const hall = await payload.create({ collection: 'venues', data: { name: `E2E Hall ${title}`, slug: `e2e-hall-${slugPart(title)}` } })
  const event = await payload.create({
    collection: 'events',
    data: { title, slug: `e2e-${slugPart(title)}`, date: inDays(0.1), venue: hall.id, category: 'club-nights', _status: 'draft' },
    draft: true,
  })
  return event.id
}

const slugPart = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-')

export async function cleanupContent() {
  const payload = await getPayload({ config })
  await payload.delete({ collection: 'ticket-tiers', where: { name: { like: 'E2E' } } })
  await payload.delete({ collection: 'ledger-entries', where: { description: { equals: 'E2E room hire' } } })
  await payload.delete({ collection: 'galleries', where: { title: { like: 'E2E' } } })
  await payload.delete({ collection: 'media', where: { alt: { like: 'E2E' } } })
  await payload.delete({ collection: 'events', where: { slug: { like: 'e2e-' } } })
  await payload.delete({ collection: 'djs', where: { slug: { like: 'e2e-' } } })
  await payload.delete({ collection: 'venues', where: { slug: { like: 'e2e-' } } })
  await payload.delete({ collection: 'team-members', where: { name: { like: 'E2E' } } })
  await payload.delete({ collection: 'subscribers', where: { email: { like: 'e2e-' } } })
}

export async function findSubscriber(email: string) {
  const payload = await getPayload({ config })
  const res = await payload.find({ collection: 'subscribers', where: { email: { equals: email } } })
  return res.docs[0] ?? null
}

/** Puts Site settings back to its starting values, as on a new site. */
export async function resetSiteSettings() {
  const payload = await getPayload({ config })
  await payload.updateGlobal({
    slug: 'site-settings',
    data: {
      categories: defaultCategories.map((c) => ({ ...c })),
      newsletter: { heading: 'Stay in the loop', subheading: 'Events, lineups, promos & more' },
      socials: { instagram: defaultInstagram, soundcloud: '', spotify: '', youtube: '' },
    },
  })
}

/** Puts Getting home back to its starting taxis and buses. */
export async function resetGettingHome() {
  const payload = await getPayload({ config })
  await payload.updateGlobal({ slug: 'getting-home', data: { rides: defaultRides } })
}
