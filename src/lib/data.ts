import 'server-only'
import { getPayload, type Where } from 'payload'
import { cache } from 'react'

import config from '@/payload.config'
import type { Event } from '@/payload-types'
import { isFeatureOn } from './featureFlags'
import { photoContexts, sortDJs } from './djs'
import { featuredFirst, pastWhere, upcomingWhere } from './eventQueries'
import { galleryEntries, galleryPhotos, publicGalleries } from './galleries'

export const getClient = cache(async () => getPayload({ config }))

/** Whether shared links show a picture. Asked by the layout and the page, so looked up once per request. */
export const linkPreviewsOn = cache(async () => isFeatureOn(await getClient(), 'linkPreviews'))

/** Whether the site is shown inside the 3D big top. Asked by the layout and the home page. */
export const houseLightsOn = cache(async () => isFeatureOn(await getClient(), 'houseLights'))

export const sitemapOn = async () => isFeatureOn(await getClient(), 'sitemap')

// Reads pass `joins` to skip the admin's join fields (an event's gallery, money and guest list, a DJ's events), which
// would otherwise cost extra queries per document for data the site never shows. Lists of events keep one
// ticket tier, which is how a stub knows to say "Tickets".
// A new object every time: Payload adds its access filter to the one it's given, so sharing one made the
// query grow with every page view until the database refused it.
const stubJoins = () => ({ ticketTiers: { limit: 1 }, gallery: false, money: false, guests: false }) as const

export const getSiteSettings = cache(async () => {
  const payload = await getClient()
  const s = await payload.findGlobal({ slug: 'site-settings', depth: 1 })
  // Exactly what Site settings shows in the admin, blanks included. Its starting values are field defaults.
  return {
    ...s,
    categories: s.categories ?? [],
    newsletter: { heading: s.newsletter?.heading ?? '', subheading: s.newsletter?.subheading ?? '' },
    socials: {
      instagram: s.socials?.instagram ?? '',
      soundcloud: s.socials?.soundcloud ?? '',
      spotify: s.socials?.spotify ?? '',
      youtube: s.socials?.youtube ?? '',
    },
  }
})

/** Whether the Privacy and Terms pages, and every link to them, show. */
export const legalPagesOn = cache(async () => isFeatureOn(await getClient(), 'legalPages'))

export async function getLegalPages() {
  const payload = await getClient()
  return payload.findGlobal({ slug: 'legal-pages', depth: 0 })
}

export async function getUpcomingEvents(opts: { limit?: number; category?: Event['category'] } = {}) {
  const payload = await getClient()
  const and: Where[] = [{ _status: { equals: 'published' } }, upcomingWhere()]
  if (opts.category) and.push({ category: { equals: opts.category } })
  const res = await payload.find({
    joins: stubJoins(),
    collection: 'events',
    where: { and },
    sort: 'date',
    limit: opts.limit ?? 50,
    depth: 1,
    overrideAccess: false,
  })
  return res.docs
}

export async function getPastEvents(limit = 12) {
  const payload = await getClient()
  const res = await payload.find({
    joins: stubJoins(),
    collection: 'events',
    where: { and: [{ _status: { equals: 'published' } }, pastWhere()] },
    sort: '-date',
    limit,
    depth: 1,
    overrideAccess: false,
  })
  return res.docs
}

export async function getEventBySlug(slug: string) {
  const payload = await getClient()
  const res = await payload.find({
    joins: false,
    collection: 'events',
    where: { slug: { equals: slug } },
    limit: 1,
    // 2 so the lineup's DJ profiles come with their photos.
    depth: 2,
    overrideAccess: false,
  })
  return res.docs[0] ?? null
}

export async function getPageBySlug(slug: string) {
  const payload = await getClient()
  const res = await payload.find({
    collection: 'pages',
    where: { slug: { equals: slug } },
    limit: 1,
    depth: 1,
    overrideAccess: false,
  })
  return res.docs[0] ?? null
}

/** Galleries for the Gallery page: ones with photos, newest event first. */
export async function getGalleries() {
  const payload = await getClient()
  // Only galleries with photos, so the empty ones every new event gets never use up the limit.
  const res = await payload.find({
    collection: 'galleries',
    where: { 'photos.image': { exists: true } },
    sort: '-createdAt',
    limit: 200,
    depth: 1,
    overrideAccess: false,
  })
  return publicGalleries(res.docs)
}

/** The gallery of an event, with its photos, or null when it has none yet. */
export async function getEventGallery(eventId: number) {
  const payload = await getClient()
  const res = await payload.find({
    collection: 'galleries',
    where: { event: { equals: eventId } },
    limit: 1,
    depth: 1,
    overrideAccess: false,
  })
  const gallery = res.docs[0]
  return gallery && galleryPhotos(gallery.photos).length ? gallery : null
}

/** Everyone on the About page, in the order set by dragging rows in the admin. */
export async function getTeamMembers() {
  const payload = await getClient()
  const res = await payload.find({
    collection: 'team-members',
    joins: false,
    sort: '_order',
    limit: 100,
    depth: 1,
    overrideAccess: false,
  })
  return res.docs
}

export async function getMerch() {
  const payload = await getClient()
  const res = await payload.find({ collection: 'merch', limit: 100, depth: 1, sort: 'name' })
  return res.docs
}

/** The next few events for the homepage, with featured ones pinned to the front. */
export async function getHomepageEvents(limit = 3) {
  const events = await getUpcomingEvents({ limit: 20 })
  return featuredFirst(events).slice(0, limit)
}

/** Every DJ for the DJs page, residents first. */
export async function getDJs() {
  const payload = await getClient()
  const res = await payload.find({ joins: false, collection: 'djs', limit: 500, depth: 1, overrideAccess: false })
  return sortDJs(res.docs)
}

/** The first few resident DJs for the homepage, in the same order as the DJs page. */
export async function getResidents(limit = 3) {
  const payload = await getClient()
  const res = await payload.find({
    joins: false,
    collection: 'djs',
    where: { resident: { equals: true } },
    // All of them, not `limit`: the order ignores a leading "DJ ", which the database can't do.
    pagination: false,
    depth: 1,
    overrideAccess: false,
  })
  return sortDJs(res.docs).slice(0, limit)
}

export async function getDJBySlug(slug: string) {
  const payload = await getClient()
  const res = await payload.find({
    joins: false,
    collection: 'djs',
    where: { slug: { equals: slug } },
    limit: 1,
    depth: 1,
    overrideAccess: false,
  })
  return res.docs[0] ?? null
}

/** Published events a DJ is on the lineup for, split into upcoming (soonest first) and past (latest first). */
export async function getEventsForDJ(djId: number) {
  const payload = await getClient()
  const base: Where[] = [{ _status: { equals: 'published' } }, { djs: { in: [djId] } }]
  const [upcoming, past] = await Promise.all([
    payload.find({ joins: stubJoins(), collection: 'events', where: { and: [...base, upcomingWhere()] }, sort: 'date', limit: 20, depth: 1, overrideAccess: false }),
    payload.find({ joins: stubJoins(), collection: 'events', where: { and: [...base, pastWhere()] }, sort: '-date', limit: 12, depth: 1, overrideAccess: false }),
  ])
  return { upcoming: upcoming.docs, past: past.docs }
}

export async function getVenueBySlug(slug: string) {
  const payload = await getClient()
  const res = await payload.find({
    collection: 'venues',
    where: { slug: { equals: slug } },
    limit: 1,
    depth: 1,
    // The join lists events whatever their status; the page loads published ones itself.
    joins: false,
    overrideAccess: false,
  })
  return res.docs[0] ?? null
}

/** Published events at a venue, split into upcoming (soonest first) and past (latest first). */
export async function getEventsAtVenue(venueId: number) {
  const payload = await getClient()
  const base: Where[] = [{ _status: { equals: 'published' } }, { venue: { equals: venueId } }]
  const [upcoming, past] = await Promise.all([
    payload.find({ joins: stubJoins(), collection: 'events', where: { and: [...base, upcomingWhere()] }, sort: 'date', limit: 20, depth: 1, overrideAccess: false }),
    payload.find({ joins: stubJoins(), collection: 'events', where: { and: [...base, pastWhere()] }, sort: '-date', limit: 12, depth: 1, overrideAccess: false }),
  ])
  return { upcoming: upcoming.docs, past: past.docs }
}

/** Photos on each page of a DJ's profile. */
export const DJ_PHOTOS_PER_PAGE = 24

/**
 * One page of the photos tagged with a DJ, newest first, with the gallery caption and event each
 * one came from. A page past the end returns the last page.
 */
export async function getPhotosOfDJ(djId: number, page = 1, perPage = DJ_PHOTOS_PER_PAGE) {
  const payload = await getClient()
  const where: Where = { djs: { in: [djId] } }
  const { totalDocs } = await payload.count({ collection: 'media', where, overrideAccess: false })
  const totalPages = Math.ceil(totalDocs / perPage)
  if (!totalDocs) return { page: 1, totalPages: 0, total: 0, photos: [] }
  const current = Math.min(Math.max(1, page), totalPages)
  const media = await payload.find({
    collection: 'media',
    where,
    sort: '-createdAt',
    limit: perPage,
    page: current,
    depth: 0,
    overrideAccess: false,
  })
  const result = { page: current, totalPages, total: totalDocs }
  if (!media.docs.length) return { ...result, photos: [] }
  const ids = media.docs.map((m) => m.id)
  // A photo can sit in several gallery entries or be the image of several events, so don't cap
  // these lookups at one row per photo.
  const [galleries, events] = await Promise.all([
    payload.find({ collection: 'galleries', where: { 'photos.image': { in: ids } }, limit: 200, depth: 1, overrideAccess: false }),
    payload.find({
      joins: false,
      collection: 'events',
      where: { and: [{ _status: { equals: 'published' } }, { image: { in: ids } }] },
      limit: 200,
      depth: 0,
      overrideAccess: false,
    }),
  ])
  return { ...result, photos: photoContexts(media.docs, galleryEntries(galleries.docs), events.docs) }
}

/** The address of every published event, DJ and venue, and when each last changed, for the sitemap. */
export async function getSitemapPages() {
  const payload = await getClient()
  const all = { pagination: false, depth: 0, joins: false, overrideAccess: false, select: { slug: true, updatedAt: true }, sort: '-updatedAt' } as const
  const [events, djs, venues] = await Promise.all([
    payload.find({ ...all, collection: 'events', where: { _status: { equals: 'published' } } }),
    payload.find({ ...all, collection: 'djs' }),
    payload.find({ ...all, collection: 'venues' }),
  ])
  return Object.entries({ events, djs, venues }).flatMap(([section, { docs }]) =>
    docs.flatMap(({ slug, updatedAt }) => (slug ? [{ path: `/${section}/${slug}`, updatedAt }] : [])),
  )
}
