import type { Payload, PayloadRequest } from 'payload'

import type { Event, Gallery, Media } from '@/payload-types'
import { raiseAlert } from './alerts'
import { hasEnded, pastWhere } from './eventQueries'

/**
 * Makes sure a published event that has ended has a gallery. Safe to call on every save: it does
 * nothing for drafts, events still to come, or events that already have one. Returns the gallery
 * it created, or null.
 */
export async function ensureEventGallery(
  payload: Payload,
  event: Pick<Event, 'id' | 'title' | '_status' | 'date' | 'endDate'>,
  req?: PayloadRequest,
  now?: Date,
) {
  if (event._status !== 'published' || !hasEnded(event, now)) return null
  const existing = await payload.find({
    collection: 'galleries',
    where: { event: { equals: event.id } },
    limit: 1,
    depth: 0,
    req,
  })
  if (existing.totalDocs) return null
  return payload.create({ collection: 'galleries', data: { title: event.title, event: event.id }, req })
}

/**
 * Creates galleries for published events that have ended and don't have one yet. Run hourly by
 * the Worker's scheduled job. Only looks at the most recent past events, which is all that can be
 * new since the last run. Returns the ids of the events it made galleries for.
 */
export async function createGalleriesForEndedEvents(payload: Payload, now?: Date, limit = 50) {
  const past = await payload.find({
    collection: 'events',
    joins: false,
    where: { and: [{ _status: { equals: 'published' } }, pastWhere(now)] },
    sort: '-date',
    limit,
    depth: 0,
  })
  if (!past.docs.length) return []
  const ids = past.docs.map((e) => e.id)
  const have = await payload.find({
    collection: 'galleries',
    where: { event: { in: ids } },
    limit: ids.length,
    depth: 0,
  })
  const covered = new Set(have.docs.map((g) => (typeof g.event === 'object' ? g.event?.id : g.event)))
  const created: number[] = []
  for (const ev of past.docs) {
    if (covered.has(ev.id)) continue
    // One failure (e.g. the publish hook made this one a moment ago) mustn't hold up the rest.
    try {
      await payload.create({ collection: 'galleries', data: { title: ev.title, event: ev.id } })
      created.push(ev.id)
    } catch (err) {
      payload.logger.error({ err, event: ev.id }, 'Could not create the event gallery')
      const { totalDocs } = await payload.count({ collection: 'galleries', where: { event: { equals: ev.id } } }).catch(() => ({ totalDocs: 0 }))
      if (!totalDocs) {
        await raiseAlert(payload, {
          kind: 'job',
          key: `gallery:${ev.id}`,
          title: `No photo gallery could be made for ${ev.title}`,
          detail: 'The site tries again every hour. If it keeps failing, add the gallery yourself under Galleries.',
          err,
          link: `/admin/collections/events/${ev.id}`,
        })
      }
    }
  }
  return created
}

type Photos = Gallery['photos']

/** Photos whose image loaded, so empty or broken rows never render. */
export function galleryPhotos(photos: Photos) {
  return (photos ?? []).filter((p): p is typeof p & { image: Media } => typeof p.image === 'object' && !!p.image?.url)
}

/** The cover chosen in the admin, or the first photo. */
export function galleryCover(gallery: Pick<Gallery, 'cover' | 'photos'>): Media | null {
  if (gallery.cover && typeof gallery.cover === 'object' && gallery.cover.url) return gallery.cover
  return galleryPhotos(gallery.photos)[0]?.image ?? null
}

/** The event a gallery belongs to, when the visitor is allowed to see it (published). */
export function galleryEvent(gallery: Pick<Gallery, 'event'>): Event | null {
  return gallery.event && typeof gallery.event === 'object' && gallery.event._status === 'published' ? gallery.event : null
}

/**
 * Galleries for the Gallery page: only ones with photos, whose event is published (or that have no
 * event), newest event first.
 */
export function publicGalleries<T extends Pick<Gallery, 'event' | 'photos' | 'createdAt'>>(galleries: T[]): T[] {
  const when = (g: T) => galleryEvent(g)?.date ?? g.createdAt
  return galleries
    .filter((g) => galleryPhotos(g.photos).length > 0)
    .filter((g) => !g.event || galleryEvent(g))
    .sort((a, b) => when(b).localeCompare(when(a)))
}

/** Flattens galleries into one entry per photo, each carrying its gallery's event. */
export function galleryEntries<G extends { event?: Gallery['event']; photos?: Gallery['photos'] }>(galleries: G[]) {
  return galleries.flatMap((g) =>
    (g.photos ?? []).map((p) => ({ image: p.image, caption: p.caption ?? null, event: g.event ?? null })),
  )
}
