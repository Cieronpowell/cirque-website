import { sql } from '@payloadcms/db-d1-sqlite/drizzle'
import type { Payload } from 'payload'

import type { Order, Ticket } from '@/payload-types'
import { isFeatureOn } from '../featureFlags'
import { readSignedId, sameSignature, signLink } from '../signedLink'
import { buyerKey } from '../ticketing/buyer'
import { getTicketingSettings } from '../ticketing/settings'
import { filledCard, type Stamp } from './card'

/**
 * Hand stamps: one for every night a fan's ticket was scanned at the door. Nothing extra is saved;
 * they are worked out from the scans. Behind the `handStamps` feature; see docs/hand-stamps.md.
 *
 * Fans have no accounts, so a card belongs to an email. Nobody checks that a buyer owns the email
 * they type, and a card shows where someone has been, so the link to it only ever goes out in the
 * ticket email. Never show stamps, or the link, on a page a buyer lands on after paying.
 */

type Row = { email: string; ticketId: number; eventId: number; title: string | null; date: string; slug: string | null; status: string | null }

/** Every night this person has had a ticket scanned, oldest first. */
export async function stampsOf(payload: Payload, email: string): Promise<Stamp[]> {
  const key = buyerKey(email)
  // The query narrows by the start of the address, ignoring dots, so it doesn't fetch every Gmail
  // buyer. The exact comparison is below, so that aliases of one inbox match.
  const start = key.slice(0, key.lastIndexOf('@')).replaceAll('.', '')
  const { drizzle } = payload.db as unknown as { drizzle: { all: (q: unknown) => Promise<Row[]> } }
  const rows = await drizzle.all(sql`
    SELECT o.buyer_email AS email, t.id AS ticketId, e.id AS eventId, e.title AS title, e.date AS date, e.slug AS slug, e._status AS status
    FROM orders o
    JOIN tickets t ON t.order_id = o.id
    JOIN events e ON e.id = t.event_id
    WHERE substr(replace(lower(o.buyer_email), '.', ''), 1, ${start.length}) = ${start}
      AND o.status IN ('paid', 'comp')
      AND t.status = 'checked-in'
    ORDER BY t.checked_in_at, t.id`)
  const nights = new Map<number, Stamp>()
  for (const r of rows) {
    if (buyerKey(r.email) !== key || nights.has(r.eventId)) continue
    const slug = r.status === 'published' ? r.slug : null
    nights.set(r.eventId, { eventId: r.eventId, title: r.title ?? '', date: r.date, slug, ticketId: r.ticketId })
  }
  return [...nights.values()]
}

/** The email is part of the signature, so correcting an order's email kills the link sent to the wrong person. */
const sign = (order: Pick<Order, 'id' | 'buyerEmail'>) => signLink(`cirque-stamps:${order.id}:${buyerKey(order.buyerEmail)}`)

export const stampCardPath = async (order: Pick<Order, 'id' | 'buyerEmail'>) => `/stamps/${order.id}-${await sign(order)}`

/** The stamps behind a link from a ticket email. Null when the feature is off or the link isn't one of ours. */
export async function findStampCard(payload: Payload, token: unknown): Promise<Stamp[] | null> {
  const link = readSignedId(token)
  if (!link || !(await isFeatureOn(payload, 'handStamps'))) return null
  const order = await payload.findByID({ collection: 'orders', id: link.id, depth: 0, overrideAccess: true, disableErrors: true })
  if (!order || !sameSignature(await sign(order), link.signature)) return null
  return stampsOf(payload, order.buyerEmail)
}

/**
 * What door staff are told when a scan fills someone's card, else null. Only the scan that puts the
 * last stamp on says it, so a reward can't be claimed twice. Never throws: the person is already in.
 */
export async function rewardAtDoor(payload: Payload, ticket: Ticket): Promise<string | null> {
  try {
    if (!(await isFeatureOn(payload, 'handStamps'))) return null
    const { size, reward } = (await getTicketingSettings(payload)).stamps
    if (!reward) return null
    const orderId = typeof ticket.order === 'object' ? ticket.order.id : ticket.order
    const order = await payload.findByID({ collection: 'orders', id: orderId, depth: 0, overrideAccess: true })
    if (!filledCard(await stampsOf(payload, order.buyerEmail), ticket.id, size)) return null
    return `${order.buyerName} has filled a stamp card. They get ${reward}.`
  } catch (err) {
    payload.logger.error({ err, ticket: ticket.id }, 'Could not check a stamp card at the door')
    return null
  }
}
