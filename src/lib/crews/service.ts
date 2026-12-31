import type { Payload } from 'payload'

import type { Crew, Event, Order } from '@/payload-types'
import { hasEnded } from '../eventQueries'
import { isFeatureOn } from '../featureFlags'
import { setColumnsIf } from '../ticketing/cas'
import { randomCode } from '../ticketing/codes'
import { findOrderByToken } from '../ticketing/service'
import { cleanName, CREW_CODE_LENGTH, crewCodeFrom, isCrewCode, MAX_CREW_NAME, MAX_MEMBER_NAME } from './names'

/**
 * Crews: friends who buy for the same event through one link, shown as a human pyramid with one
 * acrobat per ticket. Behind the `crews` feature; see docs/crews.md.
 */

const idOf = (v: unknown) => (typeof v === 'object' && v !== null ? (v as { id: number }).id : (v as number | null | undefined)) ?? null

/** The crew a link belongs to, with its event. Null when crews are off or the event isn't public. */
export async function findCrew(payload: Payload, code: unknown): Promise<(Crew & { event: Event }) | null> {
  if (!isCrewCode(code) || !(await isFeatureOn(payload, 'crews'))) return null
  const { docs } = await payload.find({
    collection: 'crews',
    where: { code: { equals: code } },
    limit: 1,
    depth: 2,
    joins: false,
    overrideAccess: true,
  })
  const crew = docs[0]
  if (!crew || typeof crew.event !== 'object' || crew.event._status !== 'published') return null
  return crew as Crew & { event: Event }
}

/**
 * One entry per ticket that would get someone in, in the order they were bought. An order's first
 * ticket carries the name its buyer chose to show; the rest have none. Refunded tickets drop out.
 */
export async function crewHeads(payload: Payload, crewId: number): Promise<Array<string | null>> {
  const { docs } = await payload.find({
    collection: 'orders',
    where: { and: [{ crew: { equals: crewId } }, { status: { in: ['paid', 'comp'] } }] },
    select: { crewName: true, paidAt: true, createdAt: true },
    pagination: false,
    depth: 0,
    overrideAccess: true,
  })
  // Free tickets have no paid date.
  const at = (o: { paidAt?: string | null; createdAt: string }) => o.paidAt ?? o.createdAt
  docs.sort((a, b) => at(a).localeCompare(at(b)) || a.id - b.id)
  const counts = new Map<number, number>()
  // In batches: D1 allows 100 variables per query.
  for (let i = 0; i < docs.length; i += 50) {
    const { docs: tickets } = await payload.find({
      collection: 'tickets',
      where: { and: [{ order: { in: docs.slice(i, i + 50).map((o) => o.id) } }, { status: { in: ['valid', 'checked-in'] } }] },
      select: { order: true },
      pagination: false,
      depth: 0,
      overrideAccess: true,
    })
    for (const t of tickets) counts.set(idOf(t.order)!, (counts.get(idOf(t.order)!) ?? 0) + 1)
  }
  return docs.flatMap((o) => Array.from({ length: counts.get(o.id) ?? 0 }, (_, i) => (i === 0 ? o.crewName || null : null)))
}

/** What checkout saves on the order. Never refuses a sale: a link that doesn't fit is ignored. */
export async function crewForCheckout(payload: Payload, eventId: number, code: unknown, memberName: unknown) {
  if (!code) return {}
  const crew = await findCrew(payload, code)
  if (!crew || crew.event.id !== eventId) return {}
  return { crew: crew.id, crewName: cleanName(memberName, MAX_MEMBER_NAME) || undefined }
}

export type CrewResult = { ok: true } | { ok: false; error: string }
const no = (error: string): CrewResult => ({ ok: false, error })

const ALREADY_IN = "You're already in a crew for this event."

/** The order behind a tickets page, when it can still get into a crew. */
async function orderForCrew(payload: Payload, token: unknown): Promise<Order | string> {
  if (!(await isFeatureOn(payload, 'crews'))) return 'Crews are switched off right now.'
  const order = await findOrderByToken(payload, String(token ?? ''))
  if (!order || !['paid', 'comp'].includes(order.status)) return 'Only orders with tickets can be in a crew.'
  if (hasEnded(order.event as Event)) return 'This event has finished.'
  if (order.crew) return ALREADY_IN
  return order
}

/** Puts an order in a crew, unless something else just did. */
const putInCrew = (payload: Payload, order: Order, crew: number, memberName: unknown) =>
  setColumnsIf(payload, 'orders', order.id, { crew: null }, { crew, crewName: cleanName(memberName, MAX_MEMBER_NAME) || null })

export async function startCrew(payload: Payload, token: unknown, input: { name: unknown; memberName: unknown }): Promise<CrewResult> {
  const name = cleanName(input.name, MAX_CREW_NAME)
  if (!name) return no('Give your crew a name.')
  const order = await orderForCrew(payload, token)
  if (typeof order === 'string') return no(order)
  const crew = await payload.create({
    collection: 'crews',
    data: { name, code: randomCode(CREW_CODE_LENGTH), event: idOf(order.event)!, startedBy: order.orderNumber },
    overrideAccess: true,
  })
  if (await putInCrew(payload, order, crew.id, input.memberName)) return { ok: true }
  // A double tap: the first one made the crew.
  await payload.delete({ collection: 'crews', id: crew.id, overrideAccess: true })
  return { ok: true }
}

/** For someone who bought before they got the link. */
export async function joinCrew(payload: Payload, token: unknown, input: { link: unknown; memberName: unknown }): Promise<CrewResult> {
  const crew = await findCrew(payload, crewCodeFrom(input.link))
  if (!crew) return no("That crew link doesn't work. Ask your friend to send it again.")
  const order = await orderForCrew(payload, token)
  if (typeof order === 'string') return no(order)
  if (crew.event.id !== idOf(order.event)) return no(`That crew is for ${crew.event.title}, not this event.`)
  if (await putInCrew(payload, order, crew.id, input.memberName)) return { ok: true }
  // Something else got there first: a double tap, or another crew from another tab.
  const now = await findOrderByToken(payload, String(token))
  return idOf(now?.crew) === crew.id ? { ok: true } : no(ALREADY_IN)
}

/** Everything the crew part of a tickets page shows. */
export async function crewOfOrder(payload: Payload, order: Order) {
  const id = idOf(order.crew)
  if (!id) return null
  const crew = await payload.findByID({ collection: 'crews', id, depth: 0, joins: false, overrideAccess: true, disableErrors: true })
  if (!crew) return null
  return { name: crew.name, code: crew.code, startedIt: crew.startedBy === order.orderNumber, heads: await crewHeads(payload, id) }
}
