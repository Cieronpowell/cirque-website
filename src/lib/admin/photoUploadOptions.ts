import type { Payload } from 'payload'

import { djMeta, type DjOption } from './newEventOptions'

export type GalleryOption = { id: number; name: string; title: string; photoCount: number }

/** "Dec 20, 2026", in Whistler. */
const nightOf = (iso: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Vancouver', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(iso))

/** Galleries (newest night first) and DJs to choose from on the Add photos page. */
export async function loadPhotoUploadOptions(payload: Payload): Promise<{ galleries: GalleryOption[]; djs: DjOption[] }> {
  const [galleries, events, djs] = await Promise.all([
    payload.find({
      collection: 'galleries',
      pagination: false,
      // Ids only: a full gallery's photos aren't needed to count them.
      depth: 0,
      select: { title: true, event: true, photos: true, createdAt: true },
      overrideAccess: true,
    }),
    payload.find({
      collection: 'events',
      pagination: false,
      depth: 0,
      joins: false,
      draft: true,
      select: { date: true },
      overrideAccess: true,
    }),
    payload.find({
      collection: 'djs',
      pagination: false,
      depth: 0,
      joins: false,
      sort: 'name',
      select: { name: true, resident: true, genres: true, basedIn: true },
      overrideAccess: true,
    }),
  ])
  const dates = new Map(events.docs.map((e) => [e.id, e.date]))
  const rows = galleries.docs.map((g) => {
    const date = dates.get((typeof g.event === 'object' ? g.event?.id : g.event) ?? 0)
    return {
      when: date ?? g.createdAt,
      option: { id: g.id, title: g.title, name: date ? `${g.title} (${nightOf(date)})` : g.title, photoCount: g.photos?.length ?? 0 },
    }
  })
  return {
    galleries: rows.sort((a, b) => b.when.localeCompare(a.when)).map((r) => r.option),
    djs: djs.docs.map((d) => ({ id: d.id, name: d.name, meta: djMeta(d) })),
  }
}
