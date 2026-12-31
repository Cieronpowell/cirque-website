import { sql } from '@payloadcms/db-d1-sqlite/drizzle'
import type { Payload } from 'payload'

import type { Order, Ticket } from '@/payload-types'
import { isFeatureOn } from '../featureFlags'
import { readSignedId, sameSignature, signLink } from '../signedLink'
import { buyerKey } from '../ticketing/buyer'
import { getTicketingSettings } from '../ticketing/settings'
import { siteUrl } from '../ticketing/env'
import { filledCard, type Stamp } from './card'
import { stampCodeEmail } from './email'
import { promoWords, type StampPromo } from './reward'

/**
 * Hand stamps: one for every night a fan's ticket was scanned at the door. They are worked
 * out from the scans; only the promo code a full card earns is saved. Behind the `handStamps` feature; see docs/hand-stamps.md.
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

/** The person behind a link from a ticket email, and their stamps. Null when the feature is off or the link isn't one of ours. */
export async function findStampCard(payload: Payload, token: unknown): Promise<{ email: string; stamps: Stamp[] } | null> {
  const link = readSignedId(token)
  if (!link || !(await isFeatureOn(payload, 'handStamps'))) return null
  const order = await payload.findByID({ collection: 'orders', id: link.id, depth: 0, overrideAccess: true, disableErrors: true })
  if (!order || !sameSignature(await sign(order), link.signature)) return null
  return { email: order.buyerEmail, stamps: await stampsOf(payload, order.buyerEmail) }
}

export type StampCode = { code: string; promo: StampPromo; used: boolean }

/**
 * The promo code one of someone's full cards earned. It is made the first time it's asked for, unless
 * `promo` is null; null when there is none. The code itself is worked out from the person and the card's
 * number, and codes are unique, so two scans or page loads at once can't make two, and refunding a night
 * and coming again can't earn the same card twice.
 */
export async function codeForCard(payload: Payload, email: string, card: number, promo: StampPromo | null): Promise<StampCode | null> {
  const key = buyerKey(email)
  const code = `STAMPS-${(await signLink(`cirque-stamp-code:${key}:${card}`)).slice(0, 12).toUpperCase()}`
  const find = async () =>
    (await payload.find({ collection: 'promo-codes', where: { code: { equals: code } }, limit: 1, depth: 0, overrideAccess: true })).docs[0]
  let saved = await find()
  if (!saved && promo) {
    try {
      saved = await payload.create({
        collection: 'promo-codes',
        data: { code, discountType: 'percent', amount: promo.percent, maxTickets: promo.tickets, maxUses: 1, active: true, notes: `Stamp card ${card}, ${key}` },
        overrideAccess: true,
      })
    } catch (err) {
      saved = await find()
      if (!saved) throw err
    }
  }
  if (!saved) return null
  const { totalDocs } = await payload.count({
    collection: 'orders',
    where: { and: [{ promoCode: { equals: saved.id } }, { status: { in: ['paid', 'comp'] } }] },
    overrideAccess: true,
  })
  return { code, promo: { percent: saved.amount, tickets: saved.maxTickets || null }, used: totalDocs > 0 }
}

/** Someone is standing at the door, so don't wait longer than this for the email to go. */
const EMAIL_WAIT_MS = 4_000

/** Makes the code a card earned and emails it. Says whether the email went; the code is on the card either way. */
async function sendCode(payload: Payload, order: Order, card: number, promo: StampPromo, supportEmail: string | null): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const earned = await codeForCard(payload, order.buyerEmail, card, promo)
    if (!earned) return false
    const site = siteUrl()
    const mail = stampCodeEmail({ name: order.buyerName, code: earned.code, promo: earned.promo, siteUrl: site, cardUrl: `${site}${await stampCardPath(order)}`, supportEmail })
    await Promise.race([
      payload.sendEmail({ to: order.buyerEmail, ...mail, ...(supportEmail ? { replyTo: supportEmail } : {}) }),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`No answer in ${EMAIL_WAIT_MS} ms`)), EMAIL_WAIT_MS)
      }),
    ])
    return true
  } catch (err) {
    payload.logger.error({ err, order: order.orderNumber }, 'Could not email a stamp card code')
    return false
  } finally {
    clearTimeout(timer)
  }
}

/**
 * What door staff are told when a scan fills someone's card, else null. Only the scan that puts the
 * last stamp on says it, so a reward can't be claimed twice. Never throws: the person is already in.
 */
export async function rewardAtDoor(payload: Payload, ticket: Ticket): Promise<string | null> {
  try {
    if (!(await isFeatureOn(payload, 'handStamps'))) return null
    const { stamps, supportEmail } = await getTicketingSettings(payload)
    const { size, promo, reward } = stamps
    if (!reward && !promo) return null
    const orderId = typeof ticket.order === 'object' ? ticket.order.id : ticket.order
    const order = await payload.findByID({ collection: 'orders', id: orderId, depth: 0, overrideAccess: true })
    const card = filledCard(await stampsOf(payload, order.buyerEmail), ticket.id, size)
    if (!card) return null
    const lines = [`${order.buyerName} has filled a stamp card.`]
    if (reward) lines.push(`Give them ${reward}.`)
    if (promo) {
      const emailed = await sendCode(payload, order, card, promo, supportEmail)
      lines.push(`They ${reward ? 'also ' : ''}get ${promoWords(promo, 'their')}: the code is ${emailed ? 'in their email' : 'on their stamp card'}.`)
    }
    return lines.join(' ')
  } catch (err) {
    payload.logger.error({ err, ticket: ticket.id }, 'Could not check a stamp card at the door')
    return null
  }
}
