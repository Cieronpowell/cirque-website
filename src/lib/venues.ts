import { eventLocation } from './format'
import { slugify } from './slugField'

/** Venue helpers shared by the site, emails and the migration. Pure, so they're unit tested. */

export type VenueLike = {
  id: number
  name: string
  slug?: string | null
  address?: string | null
  city?: string | null
  mapUrl?: string | null
}

type EventPlace = { venue?: number | VenueLike | null; city?: string | null }

/** The venue document when the relationship is populated, otherwise null (bare id or empty). */
export function venueOf<T extends VenueLike>(value: number | T | null | undefined): T | null {
  return typeof value === 'object' && value !== null ? value : null
}

/** Where an event is, for one line of text: venue name and city, skipping whichever is empty. */
export function placeOf(event: EventPlace) {
  const venue = venueOf(event.venue)
  const city = venue?.city?.trim() || event.city?.trim() || ''
  return { venue, name: venue?.name?.trim() || '', city }
}

/** Venue and city on one line, e.g. "The GLC • Whistler, BC". */
export function locationOf(event: EventPlace) {
  const { name, city } = placeOf(event)
  return eventLocation(name, city)
}

/** The venue's map link, or a map search for its name, address and city. Null when there's nothing to search. */
export function mapLinkOf(venue: Pick<VenueLike, 'name' | 'address' | 'city' | 'mapUrl'>) {
  if (venue.mapUrl?.trim()) return venue.mapUrl.trim()
  const query = [venue.name, venue.address, venue.city].map((s) => s?.trim()).filter(Boolean).join(', ')
  return query ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}` : null
}

/** Venue names the same apart from case and spacing count as one venue when the old text is converted. */
export const venueKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('en')

type OldEvent = { venue: string | null; city: string | null }

/**
 * Plans the venue records to make from events' old free-text venue: one per distinct name (ignoring
 * case and spacing), named as it was first written, with the city most of its events used and a
 * unique slug. Blank venues are skipped. Rows should be in id order so "first written" is stable.
 */
export function planVenues(events: OldEvent[]) {
  const groups = new Map<string, { name: string; cities: Map<string, number> }>()
  for (const e of events) {
    const name = e.venue?.trim().replace(/\s+/g, ' ')
    if (!name) continue
    const key = venueKey(name)
    const group = groups.get(key) ?? { name, cities: new Map() }
    const city = e.city?.trim()
    if (city) group.cities.set(city, (group.cities.get(city) ?? 0) + 1)
    groups.set(key, group)
  }
  const slugs = new Set<string>()
  return [...groups].map(([key, { name, cities }]) => {
    // Most used city; ties go to the one seen first.
    let city: string | null = null
    let best = 0
    for (const [c, n] of cities) if (n > best) [city, best] = [c, n]
    const base = slugify(name) || 'venue'
    let slug = base
    for (let n = 2; slugs.has(slug); n++) slug = `${base}-${n}`
    slugs.add(slug)
    return { key, name, city, slug }
  })
}
