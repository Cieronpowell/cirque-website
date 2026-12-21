import type { Payload } from 'payload'

export type DjOption = { id: number; name: string; meta: string }

/** "Resident · House, Disco · Whistler, BC": enough to tell two DJs apart in the picker. */
export function djMeta(dj: { resident?: boolean | null; genres?: string[] | null; basedIn?: string | null }) {
  return [dj.resident ? 'Resident' : null, (dj.genres ?? []).slice(0, 2).join(', ') || null, dj.basedIn || null]
    .filter(Boolean)
    .join(' · ')
}

/** Venues used before, most used first, so the usual rooms are one tap away. */
export function venueSuggestions(venues: Array<string | null | undefined>, max = 8): string[] {
  const counts = new Map<string, { name: string; n: number }>()
  for (const v of venues) {
    const name = v?.trim()
    if (!name) continue
    const key = name.toLowerCase()
    const hit = counts.get(key)
    if (hit) hit.n++
    else counts.set(key, { name, n: 1 })
  }
  return [...counts.values()]
    .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name))
    .slice(0, max)
    .map((v) => v.name)
}

export async function loadNewEventOptions(payload: Payload) {
  const [djs, events] = await Promise.all([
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
    venues: venueSuggestions(events.docs.map((e) => e.venue)),
  }
}
