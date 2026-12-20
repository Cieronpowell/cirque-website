import type { Payload, PayloadRequest } from 'payload'

import type { Event, Gallery, Media } from '@/payload-types'

/**
 * Makes sure a published event has a gallery. Safe to call on every save: it does nothing when the
 * event is a draft or already has one. Returns the gallery it created, or null.
 */
export async function ensureEventGallery(
  payload: Payload,
  event: Pick<Event, 'id' | 'title' | '_status'>,
  req?: PayloadRequest,
) {
  if (event._status !== 'published') return null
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
