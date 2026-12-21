import type { Payload } from 'payload'

import type { Dj, Event } from '@/payload-types'
import { venueOf } from '@/lib/venues'

export type DjGig = Pick<Event, 'id' | 'title' | 'date' | 'endDate' | '_status'> & {
  /** Venue name, or null when the event has no venue. */
  venue: string | null
  /** 1-based place in the running order. */
  slot: number
  ofSlots: number
}

/**
 * Splits a DJ's events into coming up (soonest first) and played (latest first). A night counts as
 * played once it has ended, the same rule as the event's stage.
 */
export function splitGigs(gigs: DjGig[], now: Date) {
  const ended = (g: DjGig) => new Date(g.endDate ?? g.date) <= now
  const upcoming = gigs.filter((g) => !ended(g)).sort((a, b) => a.date.localeCompare(b.date))
  const played = gigs.filter(ended).sort((a, b) => b.date.localeCompare(a.date))
  return { upcoming, played }
}

/** "Opening set", "Closing set" or "Set 2 of 4", from the place in the lineup. */
export function slotLabel(slot: number, of: number) {
  if (of <= 1) return 'Only DJ'
  if (slot === 1) return 'Opening set'
  if (slot === of) return 'Closing set'
  return `Set ${slot} of ${of}`
}

export type DjOverview = {
  dj: Dj
  upcoming: DjGig[]
  played: DjGig[]
  photoCount: number
}

export async function loadDjOverview(payload: Payload, id: number | string, now = new Date()): Promise<DjOverview | null> {
  const dj = await payload.findByID({ collection: 'djs', id, depth: 1, overrideAccess: true, joins: false }).catch(() => null)
  if (!dj) return null
  const [events, photos] = await Promise.all([
    payload.find({
      collection: 'events',
      where: { djs: { contains: dj.id } },
      draft: true,
      pagination: false,
      // 1 with only names populated, so each gig shows its venue's name.
      depth: 1,
      populate: { venues: { name: true }, djs: { name: true } },
      joins: false,
      select: { title: true, date: true, endDate: true, venue: true, djs: true, _status: true },
      overrideAccess: true,
    }),
    payload.count({ collection: 'media', where: { djs: { contains: dj.id } }, overrideAccess: true }),
  ])
  const gigs: DjGig[] = events.docs.map((e) => {
    const ids = (e.djs ?? []).map((d) => (typeof d === 'object' ? d.id : d))
    return {
      id: e.id,
      title: e.title,
      date: e.date,
      endDate: e.endDate,
      venue: venueOf(e.venue)?.name ?? null,
      _status: e._status,
      slot: ids.indexOf(dj.id) + 1,
      ofSlots: ids.length,
    }
  })
  return { dj, ...splitGigs(gigs, now), photoCount: photos.totalDocs }
}
