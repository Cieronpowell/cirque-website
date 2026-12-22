import type { Payload } from 'payload'

import type { Venue } from '@/payload-types'
import { summarize, type EntryRow, type OrderRow } from '@/lib/ticketing/accounting'
import { eventStage, type EventStage } from './eventOverview'

/** One of the Cirque's nights at the venue, as a row of the venue's events table. */
export type VenueNight = {
  id: number
  title: string
  date: string
  endDate?: string | null
  _status?: 'draft' | 'published' | null
  /** First DJ in the running order, or null when the lineup is empty. */
  headliner: string | null
  /** Tickets sold (valid or checked in). */
  sold: number
  /** Tickets on offer across the tiers fans can see; 0 when sold elsewhere or not set up. */
  capacity: number
  stage: EventStage
  /** Profit in cents once money has been logged for the night, otherwise null. */
  profit: number | null
}

/** Coming-up nights first (soonest first), then ended ones (latest first), like the mockup. */
export function orderNights(nights: VenueNight[]) {
  const ended = (n: VenueNight) => n.stage === 'ended'
  return [
    ...nights.filter((n) => !ended(n)).sort((a, b) => a.date.localeCompare(b.date)),
    ...nights.filter(ended).sort((a, b) => b.date.localeCompare(a.date)),
  ]
}

const average = (values: number[]) => (values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null)

/**
 * The headline numbers for a venue. Averages only use nights that have ended, and only those with
 * something to average (tickets sold, or money logged), so a fresh draft can't drag them down.
 */
export function venueStats(nights: VenueNight[]) {
  const ended = nights.filter((n) => n.stage === 'ended')
  const next = orderNights(nights).find((n) => n.stage !== 'ended') ?? null
  return {
    nights: nights.length,
    played: ended.length,
    next,
    averageCrowd: average(ended.filter((n) => n.sold > 0).map((n) => n.sold)),
    averageProfit: average(ended.filter((n) => n.profit !== null).map((n) => n.profit!)),
  }
}

export type VenueOverview = {
  venue: Venue
  nights: VenueNight[]
  stats: ReturnType<typeof venueStats>
}

const idOf = (v: number | { id: number } | null | undefined) => (typeof v === 'object' && v !== null ? v.id : v)

/** Everything the venue Overview tab shows, loaded as an admin (team notes included). */
export async function loadVenueOverview(payload: Payload, id: number | string, now = new Date()): Promise<VenueOverview | null> {
  const venue = await payload.findByID({ collection: 'venues', id, depth: 1, overrideAccess: true, joins: false }).catch(() => null)
  if (!venue) return null

  const events = await payload.find({
    collection: 'events',
    where: { venue: { equals: venue.id } },
    draft: true,
    pagination: false,
    depth: 1,
    populate: { djs: { name: true } },
    joins: false,
    select: { title: true, date: true, endDate: true, djs: true, ticketUrl: true, _status: true },
    overrideAccess: true,
  })
  const ids = events.docs.map((e) => e.id)
  if (!ids.length) return { venue, nights: [], stats: venueStats([]) }

  // D1 allows 100 bound values per query, so ask about the events 40 at a time.
  const batches = Array.from({ length: Math.ceil(ids.length / 40) }, (_, i) => ids.slice(i * 40, (i + 1) * 40))
  const each = async <T,>(load: (batch: number[]) => Promise<{ docs: T[] }>) =>
    (await Promise.all(batches.map(load))).flatMap((r) => r.docs)
  const [tiers, tickets, orders, entries] = await Promise.all([
    each((batch) =>
      payload.find({
        collection: 'ticket-tiers',
        where: { event: { in: batch } },
        pagination: false,
        depth: 0,
        select: { event: true, capacity: true, active: true },
        overrideAccess: true,
      }),
    ),
    each((batch) =>
      payload.find({
        collection: 'tickets',
        where: { and: [{ event: { in: batch } }, { status: { in: ['valid', 'checked-in'] } }] },
        pagination: false,
        depth: 0,
        select: { event: true },
        overrideAccess: true,
      }),
    ),
    each((batch) =>
      payload.find({
        collection: 'orders',
        where: { and: [{ event: { in: batch } }, { status: { in: ['paid', 'comp', 'refunded'] } }] },
        pagination: false,
        depth: 0,
        overrideAccess: true,
      }),
    ),
    each((batch) =>
      payload.find({ collection: 'ledger-entries', where: { event: { in: batch } }, pagination: false, depth: 0, overrideAccess: true }),
    ),
  ])

  const tally = <T,>(rows: T[], key: (r: T) => number | null | undefined, amount: (r: T) => number) =>
    rows.reduce<Record<number, number>>((acc, r) => {
      const k = key(r)
      if (k != null) acc[k] = (acc[k] ?? 0) + amount(r)
      return acc
    }, {})
  const sold = tally(tickets, (t) => idOf(t.event), () => 1)
  const capacity = tally(
    tiers.filter((t) => t.active !== false),
    (t) => idOf(t.event),
    (t) => t.capacity ?? 0,
  )
  const onSale = new Set(tiers.filter((t) => t.active !== false).map((t) => idOf(t.event)))

  const orderRows: OrderRow[] = orders.map((o) => ({
    ...o,
    event: idOf(o.event) ?? null,
    ticketCount: (o.items ?? []).reduce((n, i) => n + (i.quantity ?? 0), 0),
  }))
  const entryRows: EntryRow[] = entries.map((e) => ({ ...e, event: idOf(e.event) ?? null }))
  const titles = Object.fromEntries(events.docs.map((e) => [String(e.id), { title: e.title, date: e.date }]))
  const profit = new Map(summarize(orderRows, entryRows, titles).rows.map((r) => [r.eventId, r.profit]))

  const nights: VenueNight[] = events.docs.map((e) => {
    const first = (e.djs ?? [])[0]
    return {
      id: e.id,
      title: e.title,
      date: e.date,
      endDate: e.endDate,
      _status: e._status,
      headliner: typeof first === 'object' && first ? first.name : null,
      sold: sold[e.id] ?? 0,
      capacity: capacity[e.id] ?? 0,
      // A rough "on sale": the exact tier windows live on the event's own Overview.
      stage: eventStage(e, { now, tiersOnSale: onSale.has(e.id) }),
      profit: profit.get(String(e.id)) ?? null,
    }
  })
  return { venue, nights: orderNights(nights), stats: venueStats(nights) }
}
