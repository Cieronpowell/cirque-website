import type { Payload, Where } from 'payload'

import type { Event, Order, Ticket, TicketTier, User } from '@/payload-types'
import { tierAvailability, type TierAvailability } from './availability'
import { buyerKey, buyerSearch, limitError } from './buyer'
import { compareAndSetStatus, setColumns, setColumnsIf } from './cas'
import { newAccessToken, newOrderNumber, newTicketCode } from './codes'
import { chargeCard } from './charge'
import { ticketEmail } from './email'
import type { PaymentMode } from './env'
import { hashIp } from './hash'
import { toCents } from './money'
import { computeTotals, type OrderTotals, type PriceLine } from './pricing'
import { checkPromo, normalizePromoCode } from './promo'
import { getTicketingSettings } from './settings'
import { processingFeeOf, verifySquareSignature, type SquareClient, type SquarePayment, type SquareRefund } from './square'
import { applyMerchPayment, applyMerchRefund } from '../merch/service'
import { clearAlert, raiseAlert } from '../alerts'
import { ticketEmailKey } from '../alerts/missedEmails'
import { refundFailedAlert } from '../alerts/refunds'
import { crewForCheckout } from '../crews/service'
import { isFeatureOn } from '../featureFlags'
import { payFirstOwner, takePassedOnTicket } from '../passOn/transfer'
import { stampCardPath } from '../stamps/service'
import { calendarLinks } from '../calendar'
import { placeOf } from '../venues'

export { getTicketingSettings, hashIp }

export type TicketingDeps = {
  payload: Payload
  square: SquareClient | null
  mode: PaymentMode
  siteUrl: string
  /** Apple Wallet is set up, so ticket emails link to each ticket's pass. */
  appleWallet?: boolean
  now?: () => Date
}

const nowOf = (deps: Pick<TicketingDeps, 'now'>) => (deps.now ? deps.now() : new Date())
const dollars = (cents: number) => cents / 100
const idOf = (v: unknown): number | string | null =>
  v == null ? null : typeof v === 'object' ? ((v as { id: number | string }).id ?? null) : (v as number | string)

/** Tickets that count against capacity: sold, checked in, or held by a checkout that hasn't timed out. */
function takenWhere(now: Date): Where {
  return {
    or: [
      { status: { in: ['valid', 'checked-in'] } },
      { and: [{ status: { equals: 'held' } }, { expiresAt: { greater_than: now.toISOString() } }] },
    ],
  }
}

export async function countTaken(payload: Payload, tierIds: Array<number | string>, now: Date) {
  const out: Record<string, number> = {}
  for (const id of tierIds) {
    const { totalDocs } = await payload.count({
      collection: 'tickets',
      where: { and: [{ tier: { equals: id } }, takenWhere(now)] },
      overrideAccess: true,
    })
    out[String(id)] = totalDocs
  }
  return out
}

/**
 * How many of each tier this person already has (sold, or held in a live checkout), across all
 * their orders for the event. Goes by the tickets themselves, so void and refunded ones don't count.
 */
export async function countTakenByBuyer(
  payload: Payload,
  input: { eventId: number | string; tierIds: Array<number | string>; email: string },
  now: Date,
) {
  const out: Record<string, number> = Object.fromEntries(input.tierIds.map((id) => [String(id), 0]))
  if (!input.tierIds.length) return out
  const key = buyerKey(input.email)
  // The query narrows by email; the exact comparison is here, so that aliases of one inbox match.
  const { docs } = await payload.find({
    collection: 'orders',
    where: {
      and: [
        { event: { equals: input.eventId } },
        { status: { in: ['pending', 'paid', 'comp'] } },
        { or: buyerSearch(input.email).map((text) => ({ buyerEmail: { contains: text } })) },
      ],
    },
    select: { buyerEmail: true },
    pagination: false,
    depth: 0,
    overrideAccess: true,
  })
  const mine = docs.filter((o) => buyerKey(o.buyerEmail) === key).map((o) => o.id)
  // In batches: D1 allows 100 variables per query.
  for (let i = 0; i < mine.length; i += 50) {
    for (const id of input.tierIds) {
      const { totalDocs } = await payload.count({
        collection: 'tickets',
        where: { and: [{ tier: { equals: id } }, { order: { in: mine.slice(i, i + 50) } }, takenWhere(now)] },
        overrideAccess: true,
      })
      out[String(id)] += totalDocs
    }
  }
  return out
}

/** The tiers shown on an event page, with what's left and whether each can be bought now. */
export async function eventTiers(payload: Payload, event: Pick<Event, 'id' | 'date'>, now = new Date()) {
  const { docs } = await payload.find({
    collection: 'ticket-tiers',
    where: { and: [{ event: { equals: event.id } }, { active: { equals: true } }] },
    sort: 'sortOrder',
    limit: 50,
    depth: 0,
    overrideAccess: true,
  })
  const taken = await countTaken(payload, docs.map((t) => t.id), now)
  return tierAvailability(docs, taken, { now, eventStart: event.date })
}

/**
 * Marks abandoned checkouts as expired and frees their tickets. Runs lazily (on each checkout and
 * order page) instead of on a timer. A late payment for one of these is still handled.
 */
export async function expireStaleOrders(payload: Payload, now: Date) {
  const { docs } = await payload.find({
    collection: 'orders',
    where: { and: [{ status: { equals: 'pending' } }, { expiresAt: { less_than: now.toISOString() } }] },
    limit: 50,
    depth: 0,
    overrideAccess: true,
  })
  for (const o of docs) await releaseOrder(payload, o.id)
}

/** Unpaid checkouts one person (email) or one address may have open at once. */
export const MAX_LIVE_ORDERS_PER_EMAIL = 1
export const MAX_LIVE_ORDERS_PER_IP = 3

export type CheckoutInput = {
  eventId: number | string
  quantities: Record<string, number>
  name: unknown
  email: unknown
  promoCode?: unknown
  acceptPolicy: boolean
  /** The crew whose link they came through, and what it should call them. */
  crewCode?: unknown
  crewName?: unknown
  /** Buyer's IP address, for the hold limit. */
  ip?: string | null
}

export type CheckoutResult =
  /** Free order: tickets are issued, go to the order page. */
  | { ok: true; next: 'done'; redirectUrl: string; orderNumber: string }
  /** Tickets are held: take the card on the event page, then call payOrder with this token. */
  | { ok: true; next: 'pay'; token: string; orderNumber: string; total: number; expiresAt: string }
  | { ok: false; error: string; field?: 'quantities' | 'name' | 'email' | 'promoCode' | 'acceptPolicy' }

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/**
 * Starts a checkout: checks the request, holds the tickets so nobody else can buy them, then
 * sends the fan to Square to pay. Holds are made without database transactions (Cloudflare D1
 * has none): each ticket is inserted, then the tier is counted again; if that pushed it over
 * capacity the holds are released and the fan is told it sold out. Two fans racing for the
 * last ticket can both be turned away, but a tier can never be oversold by checkout.
 */
export async function startCheckout(deps: TicketingDeps, input: CheckoutInput): Promise<CheckoutResult> {
  const { payload } = deps
  const now = nowOf(deps)
  if (deps.mode === 'off') return { ok: false, error: 'Online ticket sales are not open yet.' }

  const name = typeof input.name === 'string' ? input.name.trim().slice(0, 120) : ''
  if (!name) return { ok: false, error: 'Please enter your name.', field: 'name' }
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : ''
  if (email.length > 254 || !EMAIL_RE.test(email))
    return { ok: false, error: 'Please enter a valid email address.', field: 'email' }
  if (!input.acceptPolicy) return { ok: false, error: 'Please accept the ticket policy.', field: 'acceptPolicy' }

  const settings = await getTicketingSettings(payload)
  const event = await payload
    .findByID({ collection: 'events', id: input.eventId, depth: 0, overrideAccess: false })
    .catch(() => null)
  if (!event || event._status !== 'published') return { ok: false, error: 'That event is not available.' }

  await expireStaleOrders(payload, now)
  const ipHash = input.ip ? await hashIp(input.ip) : null
  const live = (extra: Where) =>
    payload.count({
      collection: 'orders',
      where: { and: [{ status: { equals: 'pending' } }, { expiresAt: { greater_than: now.toISOString() } }, extra] },
      overrideAccess: true,
    })
  if ((await live({ buyerEmail: { equals: email } })).totalDocs >= MAX_LIVE_ORDERS_PER_EMAIL ||
      (ipHash && (await live({ ipHash: { equals: ipHash } })).totalDocs >= MAX_LIVE_ORDERS_PER_IP)) {
    return {
      ok: false,
      error: `You already have tickets on hold. Finish paying for them, or try again in ${settings.holdMinutes} minutes.`,
    }
  }

  const tiers = await eventTiers(payload, event, now)
  const wanted: Array<{ tier: TierAvailability<TicketTier>; quantity: number }> = []
  for (const [tierId, raw] of Object.entries(input.quantities)) {
    const quantity = Number(raw)
    if (!Number.isInteger(quantity) || quantity < 0) return { ok: false, error: 'Pick a ticket quantity.', field: 'quantities' }
    if (quantity === 0) continue
    const tier = tiers.find((t) => String(t.id) === tierId)
    if (!tier) return { ok: false, error: 'That ticket type is not available.', field: 'quantities' }
    if (tier.state !== 'on-sale')
      return { ok: false, error: `${tier.name} is ${tier.state === 'sold-out' ? 'sold out' : 'not on sale'}.`, field: 'quantities' }
    if (quantity > tier.remaining)
      return { ok: false, error: `Only ${tier.remaining} ${tier.name} ticket(s) left.`, field: 'quantities' }
    wanted.push({ tier, quantity })
  }
  const count = wanted.reduce((n, w) => n + w.quantity, 0)
  if (count === 0) return { ok: false, error: 'Pick at least one ticket.', field: 'quantities' }
  if (count > settings.maxTicketsPerOrder)
    return { ok: false, error: `You can buy up to ${settings.maxTicketsPerOrder} tickets per order.`, field: 'quantities' }

  // Per-person limits
  const limited = wanted.filter((w) => w.tier.maxPerBuyer)
  const buyerTaken = () => countTakenByBuyer(payload, { eventId: event.id, tierIds: limited.map((w) => w.tier.id), email }, now)
  const already = await buyerTaken()
  for (const w of limited) {
    const error = limitError(w.tier, w.quantity, already[String(w.tier.id)])
    if (error) return { ok: false, error, field: 'quantities' }
  }

  // Promo code
  let promo: { id: number | string; code: string; discountType: 'percent' | 'fixed'; amount: number; maxUses: number; maxTickets?: number | null } | null = null
  if (input.promoCode && String(input.promoCode).trim()) {
    const code = normalizePromoCode(input.promoCode)
    const found = code
      ? (await payload.find({ collection: 'promo-codes', where: { code: { equals: code } }, limit: 1, depth: 0, overrideAccess: true })).docs[0]
      : null
    if (!found) return { ok: false, error: "That promo code doesn't exist.", field: 'promoCode' }
    const used = await promoUses(payload, found.id, now)
    const check = checkPromo(found, { eventId: event.id, tierIds: wanted.map((w) => w.tier.id), used, now })
    if (!check.ok) return { ok: false, error: check.reason, field: 'promoCode' }
    promo = { id: found.id, code: found.code, discountType: found.discountType, amount: found.amount, maxUses: found.maxUses ?? 0, maxTickets: found.maxTickets }
  }

  const lines: PriceLine[] = wanted.map((w) => ({
    tierId: w.tier.id,
    name: w.tier.name,
    unitPrice: toCents(w.tier.price),
    quantity: w.quantity,
  }))
  const totals = computeTotals(lines, promo, settings)
  const expiresAt = new Date(now.getTime() + settings.holdMinutes * 60_000).toISOString()

  const order = await payload.create({
    collection: 'orders',
    overrideAccess: true,
    data: {
      orderNumber: newOrderNumber(),
      accessToken: newAccessToken(),
      status: 'pending',
      event: event.id as number,
      buyerName: name,
      buyerEmail: email,
      items: wanted.map((w) => ({
        tier: w.tier.id as number,
        name: w.tier.name,
        quantity: w.quantity,
        unitPrice: w.tier.price,
      })),
      promoCode: (promo?.id as number) ?? undefined,
      subtotal: dollars(totals.subtotal),
      discount: dollars(totals.discount),
      bookingFee: dollars(totals.bookingFee),
      gst: dollars(totals.gst),
      total: dollars(totals.total),
      acceptedPolicy: true,
      expiresAt,
      ipHash: ipHash ?? undefined,
      ...(await crewForCheckout(payload, event.id as number, input.crewCode, input.crewName)),
    },
  })

  // Hold the tickets, then make sure nobody else got there first.
  const held: Array<number | string> = []
  for (const w of wanted) {
    for (let i = 0; i < w.quantity; i++) {
      const t = await payload.create({
        collection: 'tickets',
        overrideAccess: true,
        data: {
          code: newTicketCode(),
          event: event.id as number,
          tier: w.tier.id as number,
          order: order.id,
          holderName: name,
          status: 'held',
          expiresAt,
        },
      })
      held.push(t.id)
    }
  }
  const after = await countTaken(payload, wanted.map((w) => w.tier.id), now)
  const oversold = wanted.find((w) => (after[String(w.tier.id)] ?? 0) > w.tier.capacity)
  if (oversold) {
    await releaseOrder(payload, order.id)
    return { ok: false, error: `Sorry, ${oversold.tier.name} just sold out.`, field: 'quantities' }
  }
  // Same check for per-person limits, in case this person has two checkouts going at once.
  // The count now includes the tickets just held.
  const mine = await buyerTaken()
  const overLimit = limited.map((w) => limitError(w.tier, mine[String(w.tier.id)], 0)).find(Boolean)
  if (overLimit) {
    await releaseOrder(payload, order.id)
    return { ok: false, error: overLimit, field: 'quantities' }
  }
  // Same check for a promo code's last use.
  if (promo && promo.maxUses > 0 && (await promoUses(payload, promo.id, now)) > promo.maxUses) {
    await releaseOrder(payload, order.id)
    return { ok: false, error: 'That code has been fully used.', field: 'promoCode' }
  }

  const orderPage = `${deps.siteUrl}/tickets/order/${order.accessToken}`

  // Free orders (100% codes) don't go through Square.
  if (totals.total === 0) {
    await completeOrder(deps, order.id, { status: 'comp' })
    return { ok: true, next: 'done', redirectUrl: orderPage, orderNumber: order.orderNumber }
  }

  return openPayment(deps, order, {
    description: (l) => `${event.title} – ${l.name}`,
    lines,
    totals,
    discountName: `Promo ${promo?.code}`,
    settings,
  })
}

/**
 * Gets an order that is holding its tickets ready for the card form, by making the matching order in Square.
 * If Square can't be reached the hold is given back.
 */
export async function openPayment(
  deps: TicketingDeps,
  order: Order,
  input: {
    lines: PriceLine[]
    /** What Square's receipt calls each line. */
    description: (line: PriceLine) => string
    totals: OrderTotals
    discountName?: string
    settings: Awaited<ReturnType<typeof getTicketingSettings>>
  },
): Promise<Extract<CheckoutResult, { next: 'pay' } | { ok: false }>> {
  const { payload } = deps
  const { lines, totals, settings } = input
  const pay = { ok: true as const, next: 'pay' as const, token: order.accessToken!, orderNumber: order.orderNumber, expiresAt: order.expiresAt! }
  if (deps.mode === 'fake') return { ...pay, total: totals.total }

  try {
    const sq = await deps.square!.createOrder({
      orderNumber: order.orderNumber,
      idempotencyKey: `order-${order.orderNumber}`,
      lines: lines.map((l) => ({ name: input.description(l), quantity: l.quantity, unitPrice: l.unitPrice })),
      discount: totals.discount > 0 ? { name: input.discountName ?? 'Discount', amount: totals.discount } : null,
      bookingFee: totals.bookingFee > 0 ? { perTicket: settings.bookingFeePerTicket, tickets: totals.ticketCount } : null,
      gstRate: settings.gstEnabled ? settings.gstRate : null,
      buyerEmail: order.buyerEmail,
    })
    // Square does the tax rounding, so its total is what the fan pays. Without tax it must match ours.
    const squareTotal = sq.total >= 0 ? sq.total : totals.total
    if (!settings.gstEnabled && Math.abs(squareTotal - totals.total) > 1) {
      throw new Error(`Square total ${squareTotal} does not match order total ${totals.total}`)
    }
    await setColumns(payload, 'orders', order.id, {
      total: dollars(squareTotal),
      gst: dollars(settings.gstEnabled ? sq.tax : 0),
      square_orderId: sq.squareOrderId,
    })
    return { ...pay, total: squareTotal }
  } catch (err) {
    payload.logger.error({ err, order: order.orderNumber }, 'Square order failed')
    await raiseAlert(payload, {
      kind: 'payment',
      key: 'square-checkout',
      title: 'Ticket checkout is not working',
      detail: 'Square refused to start a payment, so fans were asked to try again. If this keeps happening, check Square\'s status page and the Square keys.',
      err,
    })
    await releaseOrder(payload, order.id)
    return { ok: false, error: "We couldn't reach the payment system. Please try again in a minute." }
  }
}

export type PayResult = { ok: true; redirectUrl: string } | { ok: false; error: string; startAgain?: boolean }

/**
 * Charges the card the fan entered on the event page (a one-time token from Square's card form)
 * for an order startCheckout is holding. Card details never reach our server. A declined card
 * leaves the hold in place, so the fan can try another card until the hold runs out.
 */
export async function payOrder(deps: TicketingDeps, input: { token: string; sourceId: string }): Promise<PayResult> {
  const { payload } = deps
  const order = await findOrderByToken(payload, String(input.token ?? ''))
  if (!order) return { ok: false, error: 'We could not find that order. Please start again.', startAgain: true }
  const orderPage = `${deps.siteUrl}/tickets/order/${order.accessToken}`
  if (order.status === 'paid' || order.status === 'comp') return { ok: true, redirectUrl: orderPage }
  if (order.status !== 'pending' || !order.expiresAt || new Date(order.expiresAt) <= nowOf(deps)) {
    await releaseOrder(payload, order.id)
    return { ok: false, error: 'Your tickets were only held for a few minutes. Please pick them again.', startAgain: true }
  }
  const sourceId = typeof input.sourceId === 'string' ? input.sourceId.trim() : ''
  if (!sourceId || sourceId.length > 512) return { ok: false, error: 'Please enter your card details.' }

  if (deps.mode === 'fake') {
    if (sourceId !== 'fake-ok') return { ok: false, error: 'Your card was declined. Please try another card.' }
    await completeOrder(deps, order.id, { paymentId: `FAKE-${order.orderNumber}` })
    return { ok: true, redirectUrl: orderPage }
  }
  if (!deps.square || !order.square?.orderId) return { ok: false, error: 'Online ticket sales are not open yet.' }

  const charge = await chargeCard(deps.square, payload, {
    sourceId,
    amount: toCents(order.total),
    squareOrderId: order.square.orderId,
    orderNumber: order.orderNumber,
    buyerEmail: order.buyerEmail,
  })
  if (!charge.ok) return charge
  const { payment } = charge
  // From here the card may have been charged, so never ask the fan to pay again. If finishing the
  // order fails, the order page keeps checking Square and the webhook completes it too.
  try {
    await applySquarePayment(deps, payment)
  } catch (err) {
    payload.logger.error({ err, order: order.orderNumber, payment: payment.id }, 'Card charged but the order was not completed yet')
    await raiseAlert(payload, {
      kind: 'payment',
      key: `charged:${order.orderNumber}`,
      title: `Order ${order.orderNumber}: the card was charged but the order isn't finished`,
      detail: `This usually sorts itself out within a few minutes. Open the order: if it still isn't Paid, find payment ${payment.id} in Square and refund it.`,
      err,
      link: `/admin/collections/orders/${order.id}`,
    })
  }
  return { ok: true, redirectUrl: orderPage }
}

async function promoUses(payload: Payload, promoId: number | string, now: Date) {
  const { totalDocs } = await payload.count({
    collection: 'orders',
    where: {
      and: [
        { promoCode: { equals: promoId } },
        {
          or: [
            { status: { in: ['paid', 'comp'] } },
            { and: [{ status: { equals: 'pending' } }, { expiresAt: { greater_than: now.toISOString() } }] },
          ],
        },
      ],
    },
    overrideAccess: true,
  })
  return totalDocs
}

/** Gives held tickets back and marks the order as not paid. */
export async function releaseOrder(payload: Payload, orderId: number | string) {
  await payload.update({
    collection: 'tickets',
    where: { and: [{ order: { equals: orderId } }, { status: { equals: 'held' } }] },
    data: { status: 'void' },
    overrideAccess: true,
  })
  await compareAndSetStatus(payload, 'orders', orderId, ['pending'], { status: 'expired' })
}

/**
 * Marks an order paid, turns its held tickets into valid ones and emails them. Safe to call
 * more than once: Square sends several webhooks for one payment, and the return page may get
 * there first; only the call that flips the status issues tickets and sends the email.
 *
 * A payment that arrives after the hold timed out is honoured if the tickets are still free.
 * If someone else bought them meanwhile, the payment is refunded instead of overselling. Two late
 * payments can both find the last ticket free, so a late order is counted again once its tickets
 * are written, as at checkout.
 */
export async function completeOrder(
  deps: TicketingDeps,
  orderId: number | string,
  info: { status?: 'paid' | 'comp'; paymentId?: string; processingFee?: number; receiptUrl?: string } = {},
) {
  const { payload } = deps
  const now = nowOf(deps)
  const order = await payload.findByID({ collection: 'orders', id: orderId, depth: 0, overrideAccess: true })
  if (!['pending', 'expired', 'paid', 'comp'].includes(order.status)) return order

  const unpaid = order.status === 'pending' || order.status === 'expired'
  // A passed-on ticket moves over from its first owner now. It is already in the tier's count, so the checks for
  // overselling below don't apply to it.
  const passOn = order.passOnOffer
  if (unpaid && passOn && !(await takePassedOnTicket(payload, order, now))) {
    await refundLatePayment(deps, order, info)
    return payload.findByID({ collection: 'orders', id: orderId, depth: 0, overrideAccess: true })
  }
  const late = unpaid && !passOn && (order.status === 'expired' || (order.expiresAt != null && new Date(order.expiresAt) < now))
  if (late && info.status !== 'comp' && (await wouldOversell(payload, order, now))) {
    await refundLatePayment(deps, order, info)
    return payload.findByID({ collection: 'orders', id: orderId, depth: 0, overrideAccess: true })
  }

  const firstTime = unpaid
    ? await compareAndSetStatus(payload, 'orders', orderId, ['pending', 'expired'], {
        status: info.status ?? 'paid',
        paidAt: now.toISOString(),
      })
    : false

  const cols: Record<string, unknown> = {}
  if (info.paymentId) cols.square_paymentId = info.paymentId
  if (info.receiptUrl) cols.square_receiptUrl = info.receiptUrl
  if (info.processingFee) cols.processingFee = dollars(info.processingFee)
  if (Object.keys(cols).length) await setColumns(payload, 'orders', orderId, cols)
  const updated = await payload.findByID({ collection: 'orders', id: orderId, depth: 0, overrideAccess: true })

  if (firstTime) {
    // An expired checkout's tickets were voided; bring them back since the fan paid.
    await payload.update({
      collection: 'tickets',
      where: { and: [{ order: { equals: orderId } }, { status: { in: ['held', 'void'] } }] },
      data: { status: 'valid' },
      overrideAccess: true,
    })
    if (late && info.status !== 'comp' && (await wouldOversell(payload, order, now))) {
      await refundLatePayment(deps, updated, info)
      return payload.findByID({ collection: 'orders', id: orderId, depth: 0, overrideAccess: true })
    }
    await sendTicketsEmail(deps, orderId)
  }
  if (passOn) await payFirstOwner(deps, passOn, now)
  return updated
}

/** Would this (timed-out) order's tickets push any tier over capacity? Works before and after it gets them back. */
async function wouldOversell(payload: Payload, order: Order, now: Date) {
  const { docs } = await payload.find({
    collection: 'tickets',
    where: { order: { equals: order.id } },
    depth: 1,
    limit: 100,
    overrideAccess: true,
  })
  const mine = new Map<string, { tier: TicketTier; count: number; alreadyCounted: number }>()
  for (const t of docs) {
    const tier = t.tier as TicketTier
    const entry = mine.get(String(tier.id)) ?? { tier, count: 0, alreadyCounted: 0 }
    entry.count += 1
    // Tickets already given back, and holds that haven't run out, are in the tier's count.
    const held = t.status === 'held' && t.expiresAt && new Date(t.expiresAt) > now
    if (held || t.status === 'valid') entry.alreadyCounted += 1
    mine.set(String(tier.id), entry)
  }
  const taken = await countTaken(payload, [...mine.keys()], now)
  return [...mine.values()].some((m) => (taken[String(m.tier.id)] ?? 0) - m.alreadyCounted + m.count > m.tier.capacity)
}

async function refundLatePayment(
  deps: TicketingDeps,
  order: Order,
  info: { paymentId?: string; processingFee?: number; receiptUrl?: string },
) {
  const { payload } = deps
  const now = nowOf(deps)
  const won = await compareAndSetStatus(payload, 'orders', order.id, ['pending', 'expired', 'paid'], {
    status: 'refunded',
    paidAt: now.toISOString(),
    refundedAt: now.toISOString(),
  })
  if (!won) return
  const amount = toCents(order.total)
  let refund: { id?: string; status?: string } = {}
  const why = order.passOnOffer ? 'The ticket being passed on was gone when the payment arrived.' : 'Paid after the hold ran out and the tickets had sold.'
  let note = `${why} Refunded ${dollars(amount)} CAD automatically.`
  try {
    if (deps.square && info.paymentId) {
      refund = await deps.square.refundPayment({
        paymentId: info.paymentId,
        amount,
        idempotencyKey: `late-${order.orderNumber}`,
        reason: 'Tickets sold out before payment completed',
      })
    }
  } catch (err) {
    payload.logger.error({ err, order: order.orderNumber }, 'Automatic refund failed')
    await raiseAlert(payload, refundFailedAlert('orders', order, 'It sold out before the payment arrived, so the money has to go back.', err))
    note = `${why} AUTOMATIC REFUND FAILED: refund ${dollars(amount)} CAD in Square.`
    refund = { status: 'FAILED' }
  }
  await payload.update({
    collection: 'tickets',
    where: { order: { equals: order.id } },
    data: { status: 'void' },
    overrideAccess: true,
  })
  await payload.update({
    collection: 'orders',
    id: order.id,
    overrideAccess: true,
    data: {
      refundedAmount: dollars(amount),
      processingFee: info.processingFee ? dollars(info.processingFee) : order.processingFee,
      square: { ...order.square, paymentId: info.paymentId ?? order.square?.paymentId, receiptUrl: info.receiptUrl ?? order.square?.receiptUrl },
      refund: { refundId: refund.id, status: refund.status, seenIds: refund.id },
      notes: `${order.notes ?? ''}\n${note}`.trim(),
    },
  })
  const sorry = order.passOnOffer
    ? { subject: 'Sorry, that ticket has gone', what: 'Your payment came through, but the ticket that was being passed on to you had already gone.' }
    : { subject: 'Sorry, those tickets sold out', what: 'Your payment came through after your ticket hold ran out, and the tickets sold to someone else in the meantime.' }
  try {
    await payload.sendEmail({
      to: order.buyerEmail,
      subject: `${sorry.subject} (${order.orderNumber})`,
      text: `Hi ${order.buyerName},\n\n${sorry.what} We've refunded your payment in full; it can take a few days to show on your card.\n\nSorry about that. The Cirque`,
    })
  } catch (err) {
    payload.logger.error({ err, order: order.orderNumber }, 'Sold-out email failed')
    await raiseAlert(payload, {
      kind: 'email',
      key: `sold-out-email:${order.orderNumber}`,
      title: `Order ${order.orderNumber}: the "sorry, it sold out" email failed`,
      detail: `${order.buyerEmail} paid too late and doesn't know the order was cancelled. Email them yourself.`,
      err,
      link: `/admin/collections/orders/${order.id}`,
    })
  }
}

export async function sendTicketsEmail(
  deps: TicketingDeps,
  orderId: number | string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { payload } = deps
  // depth 2 so the event's venue comes with it.
  const order = await payload.findByID({ collection: 'orders', id: orderId, depth: 2, overrideAccess: true, showHiddenFields: true })
  if (order.status !== 'paid' && order.status !== 'comp') return { ok: false, error: 'Only paid orders have tickets to send.' }
  const event = order.event as Event
  const { docs: tickets } = await payload.find({
    collection: 'tickets',
    where: { and: [{ order: { equals: orderId } }, { status: { in: ['valid', 'checked-in'] } }] },
    depth: 1,
    limit: 100,
    overrideAccess: true,
  })
  const settings = await getTicketingSettings(payload)
  const mail = ticketEmail({
    siteUrl: deps.siteUrl,
    orderNumber: order.orderNumber,
    accessToken: order.accessToken,
    buyerName: order.buyerName,
    event: { title: event.title, date: event.date, venue: placeOf(event).name, city: placeOf(event).city },
    tickets: tickets.map((t) => ({ code: t.code, tierName: (t.tier as TicketTier)?.name ?? 'Ticket' })),
    totalCents: toCents(order.total),
    refundPolicy: settings.refundPolicy,
    supportEmail: settings.supportEmail,
    gstNumber: settings.gstEnabled ? settings.gstNumber : null,
    appleWallet: Boolean(deps.appleWallet) && (await isFeatureOn(payload, 'appleWallet')),
    stampCardUrl: (await isFeatureOn(payload, 'handStamps')) ? `${deps.siteUrl}${await stampCardPath(order)}` : null,
    calendar: (await isFeatureOn(payload, 'addToCalendar')) ? calendarLinks(deps.siteUrl, event) : null,
  })
  try {
    await payload.sendEmail({
      to: order.buyerEmail,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      // Replies reach a real inbox, which mail providers also count in the sender's favour.
      ...(settings.supportEmail ? { replyTo: settings.supportEmail } : {}),
    })
    await setColumns(payload, 'orders', orderId, { emailSentAt: nowOf(deps).toISOString() })
    await clearAlert(payload, ticketEmailKey(order.orderNumber))
    return { ok: true }
  } catch (err) {
    // The tickets are still valid and on the order page; staff can resend from the admin.
    payload.logger.error({ err, order: order.orderNumber }, 'Ticket email failed')
    await raiseAlert(payload, {
      kind: 'email',
      key: ticketEmailKey(order.orderNumber),
      title: `Order ${order.orderNumber}: the ticket email failed`,
      detail: `${order.buyerEmail} has paid but has had no email. Open the order and press Resend tickets.`,
      err,
      link: `/admin/collections/orders/${order.id}`,
    })
    return { ok: false, error: `The email could not be sent: ${(err as Error).message || 'unknown error'}` }
  }
}

/** Finds our order for a Square payment and completes it if the amount matches. */
async function applySquarePayment(deps: TicketingDeps, payment: SquarePayment) {
  const { payload } = deps
  if (!payment.order_id) return { handled: false, reason: 'no order id' }
  const { docs } = await payload.find({
    collection: 'orders',
    where: { 'square.orderId': { equals: payment.order_id } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const order = docs[0]
  if (!order) return { handled: false, reason: 'unknown order' }
  if (payment.status !== 'COMPLETED') return { handled: true, reason: `payment ${payment.status}` }

  const paid = payment.amount_money?.currency === 'CAD' ? (payment.amount_money?.amount ?? 0) : 0
  const location = process.env.SQUARE_LOCATION_ID
  if (location && payment.location_id && payment.location_id !== location) {
    payload.logger.error({ order: order.orderNumber, location: payment.location_id }, 'Square payment is for another location')
    await raiseAlert(payload, {
      kind: 'payment',
      key: `payment-location:${order.orderNumber}`,
      title: `Order ${order.orderNumber}: paid at a different Square location`,
      detail: `Payment ${payment.id} did not count, so the buyer has nothing. Check the location in Square and the site's Square keys.`,
      link: `/admin/collections/orders/${order.id}`,
    })
    return { handled: true, reason: 'wrong location' }
  }
  if (paid < toCents(order.total)) {
    payload.logger.error({ order: order.orderNumber, paid }, 'Square payment is less than the order total')
    await raiseAlert(payload, {
      kind: 'payment',
      key: `payment-short:${order.orderNumber}`,
      title: `Order ${order.orderNumber}: Square took less than the total`,
      detail: `Payment ${payment.id} was ${dollars(paid)} CAD and the order is ${order.total} CAD, so the buyer has nothing yet. Check it in Square.`,
      link: `/admin/collections/orders/${order.id}`,
    })
    await payload.update({
      collection: 'orders',
      id: order.id,
      data: { notes: `${order.notes ?? ''}\nSquare payment ${payment.id} was ${paid / 100} CAD, less than the order total. Check before letting in.`.trim() },
      overrideAccess: true,
    })
    return { handled: true, reason: 'amount mismatch' }
  }
  await completeOrder(deps, order.id, {
    paymentId: payment.id,
    processingFee: processingFeeOf(payment),
    receiptUrl: payment.receipt_url,
  })
  return { handled: true, reason: 'completed' }
}

/**
 * Keeps orders in step with refunds: ones we started (their final status) and ones made in the
 * Square Dashboard (counted, and a full refund voids the tickets so they stop working at the door).
 */
async function applySquareRefund(deps: TicketingDeps, refund: SquareRefund, attempt = 0): Promise<string> {
  const { payload } = deps
  if (!refund.payment_id) return 'no payment id'
  const { docs } = await payload.find({
    collection: 'orders',
    where: { 'square.paymentId': { equals: refund.payment_id } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const order = docs[0]
  if (!order) return 'unknown order'
  const seen = (order.refund?.seenIds ?? '').split(',').filter(Boolean)
  const ours = order.refund?.refundId === refund.id

  if (refund.status === 'REJECTED' || refund.status === 'FAILED') {
    await setColumns(payload, 'orders', order.id, {
      refund_refundId: refund.id,
      refund_status: refund.status,
      notes: `${order.notes ?? ''}\nSquare refund ${refund.id} ${refund.status}. Check Square before letting this order in.`.trim(),
    })
    await raiseAlert(payload, refundFailedAlert('orders', order, `Square says refund ${refund.id} was ${refund.status!.toLowerCase()}.`))
    return `refund ${refund.status.toLowerCase()}`
  }
  if (refund.status !== 'COMPLETED') {
    if (ours) await setColumns(payload, 'orders', order.id, { refund_status: refund.status })
    return 'refund pending'
  }
  if (seen.includes(refund.id)) {
    if (ours && order.refund?.status !== 'COMPLETED')
      await setColumns(payload, 'orders', order.id, { refund_status: 'COMPLETED' })
    // If an earlier delivery marked the order refunded but stopped before voiding the tickets
    // (e.g. the Worker was cut off), Square's retry finishes the job.
    // Note: this also voids tickets an admin left valid by hand on a refunded order.
    if (order.status === 'refunded') await voidLiveTickets(payload, order.id)
    return 'refund already counted'
  }

  // A refund made in the Square Dashboard.
  const refunded = toCents(order.refundedAmount) + (refund.amount_money?.amount ?? 0)
  const full = refunded >= toCents(order.total)
  // Count it only if no other delivery counted a refund since we read the order. Square retries
  // and sends refund.created and refund.updated together, so two can arrive at once.
  const counted = await setColumnsIf(payload, 'orders', order.id, { refund_seenIds: order.refund?.seenIds || null }, {
    refundedAmount: dollars(refunded),
    refundedAt: nowOf(deps).toISOString(),
    status: full ? 'refunded' : order.status,
    refund_refundId: refund.id,
    refund_status: refund.status,
    refund_seenIds: [...seen, refund.id].join(','),
    notes: `${order.notes ?? ''}\nRefunded ${dollars(refund.amount_money?.amount ?? 0)} CAD in Square.`.trim(),
  })
  if (!counted) {
    if (attempt >= 5) throw new Error(`Order ${order.id} kept changing while counting refund ${refund.id}`)
    return applySquareRefund(deps, refund, attempt + 1)
  }
  if (full) await voidLiveTickets(payload, order.id)
  return full ? 'refunded' : 'partly refunded'
}

/** Voids an order's tickets that could still get someone in. */
async function voidLiveTickets(payload: Payload, orderId: number | string) {
  await payload.update({
    collection: 'tickets',
    where: { and: [{ order: { equals: orderId } }, { status: { in: ['valid', 'held'] } }] },
    data: { status: 'void' },
    overrideAccess: true,
  })
}

/** Square webhook: payment.* and refund.* events. */
export async function handleSquareWebhook(
  deps: TicketingDeps,
  req: { body: string; signature: string | null; signatureKey: string; notificationUrl: string },
): Promise<{ status: number; reason: string }> {
  const ok = await verifySquareSignature({
    signature: req.signature,
    signatureKey: req.signatureKey,
    notificationUrl: req.notificationUrl,
    body: req.body,
  })
  if (!ok) return { status: 401, reason: 'bad signature' }
  let event: { type?: string; data?: { object?: { payment?: SquarePayment; refund?: SquareRefund } } }
  try {
    event = JSON.parse(req.body)
  } catch {
    return { status: 400, reason: 'bad json' }
  }
  const refund = event.data?.object?.refund
  if (event.type?.startsWith('refund.') && refund) {
    return { status: 200, reason: (await applyMerchRefund(deps, refund)) ?? (await applySquareRefund(deps, refund)) }
  }
  const payment = event.data?.object?.payment
  if (!event.type?.startsWith('payment.') || !payment) return { status: 200, reason: 'ignored' }
  // Tickets and merch share one Square account, so either could be paid for here.
  const merch = await applyMerchPayment(deps, payment)
  if (merch) return { status: 200, reason: merch }
  const res = await applySquarePayment(deps, payment)
  return { status: 200, reason: res.reason }
}

/**
 * When a fan lands back on their order page before the webhook, ask Square directly.
 * Also the fallback if webhooks are not set up.
 */
export async function syncOrderWithSquare(deps: TicketingDeps, order: Order) {
  if (order.status !== 'pending' && order.status !== 'expired') return
  if (!deps.square || !order.square?.orderId) return
  try {
    const sqOrder = await deps.square.getOrder(order.square.orderId)
    const paymentId = sqOrder.tenders?.find((t) => t.payment_id)?.payment_id
    if (!paymentId) return
    await applySquarePayment(deps, await deps.square.getPayment(paymentId))
  } catch (err) {
    deps.payload.logger.warn({ err, order: order.orderNumber }, 'Could not check order with Square')
  }
}

export async function findOrderByToken(payload: Payload, token: string) {
  if (!/^[A-Z2-9]{32}$/.test(token)) return null
  const { docs } = await payload.find({
    collection: 'orders',
    where: { accessToken: { equals: token } },
    limit: 1,
    // 2 so the event's venue comes with it.
    depth: 2,
    overrideAccess: true,
  })
  return docs[0] ?? null
}

export async function orderTickets(payload: Payload, orderId: number | string) {
  const { docs } = await payload.find({
    collection: 'tickets',
    where: { and: [{ order: { equals: orderId } }, { status: { in: ['valid', 'checked-in'] } }] },
    depth: 1,
    limit: 100,
    sort: 'createdAt',
    overrideAccess: true,
  })
  return docs
}

export type CheckInResult =
  | { result: 'ok'; ticket: Ticket; message: string }
  | { result: 'already'; ticket: Ticket; message: string }
  | { result: 'invalid'; message: string }

/** Door check-in, by QR code or by ticket id (from the name lookup). A ticket for another night is refused. */
export async function checkInTicket(
  payload: Payload,
  input: ({ code: string } | { ticketId: string }) & { eventId: number | string; user: Pick<User, 'id'>; now?: Date },
): Promise<CheckInResult> {
  const { docs } = await payload.find({
    collection: 'tickets',
    where: 'code' in input ? { code: { equals: input.code.trim().toUpperCase() } } : { id: { equals: input.ticketId } },
    limit: 1,
    depth: 1,
    overrideAccess: true,
  })
  const ticket = docs[0]
  if (!ticket) {
    const passedOn =
      'code' in input &&
      (await payload.count({ collection: 'ticket-offers', where: { oldCode: { equals: input.code.trim().toUpperCase() } }, overrideAccess: true })).totalDocs
    return { result: 'invalid', message: passedOn ? 'This ticket was passed on to someone else.' : 'Not a ticket for the Cirque.' }
  }
  const who = `${ticket.holderName ?? 'Guest'} · ${(ticket.tier as TicketTier)?.name ?? ''}`
  if (String(idOf(ticket.event)) !== String(input.eventId))
    return { result: 'invalid', message: `Ticket is for another event: ${(ticket.event as Event)?.title ?? ''}` }
  if (ticket.status === 'checked-in')
    return {
      result: 'already',
      ticket,
      message: `Already scanned at ${new Date(ticket.checkedInAt!).toLocaleTimeString('en-CA', { timeZone: 'America/Vancouver', hour: 'numeric', minute: '2-digit' })}. ${who}`,
    }
  if (ticket.status !== 'valid') return { result: 'invalid', message: `Ticket is ${ticket.status === 'void' ? 'void' : 'not paid'}.` }

  // Only flip valid -> checked-in, in one statement, so two scanners can't both let it in.
  const won = await compareAndSetStatus(payload, 'tickets', ticket.id, ['valid'], {
    status: 'checked-in',
    checkedInAt: (input.now ?? new Date()).toISOString(),
    checkedInBy: Number(input.user.id),
  })
  if (!won) return { result: 'already', ticket, message: `Already scanned. ${who}` }
  const updated = await payload.findByID({ collection: 'tickets', id: ticket.id, depth: 1, overrideAccess: true })
  return { result: 'ok', ticket: updated, message: `Welcome! ${who}` }
}

/** Refunds a paid order in full (for a cancelled event) and voids its tickets. */
export async function refundOrder(deps: TicketingDeps, orderId: number | string, reason: string) {
  const { payload } = deps
  const order = await payload.findByID({ collection: 'orders', id: orderId, depth: 0, overrideAccess: true })
  if (order.status !== 'paid') return { ok: false as const, error: 'Only paid orders can be refunded.' }
  const amount = toCents(order.total) - toCents(order.refundedAmount)
  if (amount <= 0) return { ok: false as const, error: 'Nothing left to refund.' }
  let refund: { id?: string; status?: string } = { status: 'COMPLETED' }
  if (deps.mode !== 'fake') {
    if (!deps.square || !order.square?.paymentId) return { ok: false as const, error: 'No Square payment on this order.' }
    refund = await deps.square.refundPayment({
      paymentId: order.square.paymentId,
      amount,
      // New key per attempt, so a retry after a rejected refund isn't answered from Square's cache.
      idempotencyKey: `refund-${order.orderNumber}-${nowOf(deps).getTime()}`,
      reason,
    })
  }
  // The money hasn't gone back, so the order stays paid and its tickets keep working.
  if (refund.status === 'REJECTED' || refund.status === 'FAILED') {
    payload.logger.warn({ order: order.orderNumber, refund: refund.id, status: refund.status }, 'Square refused a refund')
    return { ok: false as const, error: 'Square refused the refund. Check the payment in Square.' }
  }
  await payload.update({
    collection: 'tickets',
    where: { and: [{ order: { equals: orderId } }, { status: { in: ['valid', 'held'] } }] },
    data: { status: 'void' },
    overrideAccess: true,
  })
  const updated = await payload.update({
    collection: 'orders',
    id: orderId,
    overrideAccess: true,
    data: {
      status: 'refunded',
      refundedAmount: dollars(toCents(order.refundedAmount) + amount),
      refundedAt: nowOf(deps).toISOString(),
      refund: {
        refundId: refund.id,
        status: refund.status,
        seenIds: [...(order.refund?.seenIds ?? '').split(',').filter(Boolean), refund.id].filter(Boolean).join(','),
      },
      notes: `${order.notes ?? ''}\nRefund of ${dollars(amount)} CAD requested: ${reason}`.trim(),
    },
  })
  return { ok: true as const, order: updated }
}
