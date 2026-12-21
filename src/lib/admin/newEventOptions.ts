import type { Payload } from 'payload'

export type DjOption = { id: number; name: string; meta: string }

/** "Resident · House, Disco · Whistler, BC": enough to tell two DJs apart in the picker. */
export function djMeta(dj: { resident?: boolean | null; genres?: string[] | null; basedIn?: string | null }) {
  return [dj.resident ? 'Resident' : null, (dj.genres ?? []).slice(0, 2).join(', ') || null, dj.basedIn || null]
    .filter(Boolean)
    .join(' · ')
}

export type VenueOption = { id: number; name: string; meta: string }

/** Venues, most used first (then by name), so the usual rooms are one tap away. */
export function venueOptions(
  venues: Array<{ id: number; name: string; city?: string | null; capacity?: number | null }>,
  usedVenueIds: Array<number | null | undefined>,
): VenueOption[] {
  const uses = new Map<number, number>()
  for (const id of usedVenueIds) if (id != null) uses.set(id, (uses.get(id) ?? 0) + 1)
  return [...venues]
    .sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0) || a.name.localeCompare(b.name))
    .map((v) => ({
      id: v.id,
      name: v.name,
      meta: [v.city, v.capacity ? `holds ${v.capacity}` : null].filter(Boolean).join(' · '),
    }))
}

export async function loadNewEventOptions(payload: Payload) {
  const [djs, venues, events] = await Promise.all([
    payload.find({
      collection: 'djs',
      pagination: false,
      depth: 0,
      joins: false,
      sort: 'name',
      select: { name: true, resident: true, genres: true, basedIn: true },
      overrideAccess: true,
    }),
    payload.find({
      collection: 'venues',
      pagination: false,
      depth: 0,
      joins: false,
      select: { name: true, city: true, capacity: true },
      overrideAccess: true,
    }),
    payload.find({
      collection: 'events',
      limit: 200,
      sort: '-date',
      depth: 0,
      joins: false,
      draft: true,
      select: { venue: true },
      overrideAccess: true,
    }),
  ])
  return {
    djs: djs.docs.map((d): DjOption => ({ id: d.id, name: d.name, meta: djMeta(d) })),
    venues: venueOptions(
      venues.docs,
      events.docs.map((e) => (typeof e.venue === 'object' ? e.venue?.id : e.venue)),
    ),
  }
}
