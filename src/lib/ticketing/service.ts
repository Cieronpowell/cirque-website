import type { Payload, Where } from 'payload'

import type { Event, Order, Ticket, TicketTier, User } from '@/payload-types'
import { tierAvailability, type TierAvailability } from './availability'
import { newAccessToken, newOrderNumber, newTicketCode } from './codes'
import { ticketEmail } from './email'
import type { PaymentMode } from './env'
import { toCents } from './money'
import { computeTotals, type PriceLine } from './pricing'
import { checkPromo, normalizePromoCode } from './promo'
import { processingFeeOf, verifySquareSignature, type SquareClient, type SquarePayment } from './square'
import { DEFAULT_REFUND_POLICY } from '../../globals/TicketingSettings'

export type TicketingDeps = {
  payload: Payload
  square: SquareClient | null
  mode: PaymentMode
  siteUrl: string
  now?: () => Date
}

const nowOf = (deps: Pick<TicketingDeps, 'now'>) => (deps.now ? deps.now() : new Date())
const dollars = (cents: number) => cents / 100
const idOf = (v: unknown): number | string | null =>
  v == null ? null : typeof v === 'object' ? ((v as { id: number | string }).id ?? null) : (v as number | string)

export async function getTicketingSettings(payload: Payload) {
  const s = await payload.findGlobal({ slug: 'ticketing-settings', overrideAccess: true })
  return {
    bookingFeePerTicket: toCents(s.bookingFee ?? 0),
    maxTicketsPerOrder: s.maxTicketsPerOrder || 10,
    holdMinutes: s.holdMinutes || 15,
    supportEmail: s.supportEmail || null,
    gstEnabled: Boolean(s.gst?.enabled),
    gstRate: s.gst?.rate ?? 5,
    gstNumber: s.gst?.number || null,
    refundPolicy: s.refundPolicy?.trim() || DEFAULT_REFUND_POLICY,
  }
}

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

export type CheckoutInput = {
  eventId: number | string
  quantities: Record<string, number>
  name: unknown
  email: unknown
  promoCode?: unknown
  acceptPolicy: boolean
}

export type CheckoutResult =
  | { ok: true; redirectUrl: string; orderNumber: string }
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

  // Promo code
  let promo: { id: number | string; code: string; discountType: 'percent' | 'fixed'; amount: number } | null = null
  if (input.promoCode && String(input.promoCode).trim()) {
    const code = normalizePromoCode(input.promoCode)
    const found = code
      ? (await payload.find({ collection: 'promo-codes', where: { code: { equals: code } }, limit: 1, depth: 0, overrideAccess: true })).docs[0]
      : null
    if (!found) return { ok: false, error: "That promo code doesn't exist.", field: 'promoCode' }
    const used = await payload.count({
      collection: 'orders',
      where: {
        and: [
          { promoCode: { equals: found.id } },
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
    const check = checkPromo(found, { eventId: event.id, tierIds: wanted.map((w) => w.tier.id), used: used.totalDocs, now })
    if (!check.ok) return { ok: false, error: check.reason, field: 'promoCode' }
    promo = { id: found.id, code: found.code, discountType: found.discountType, amount: found.amount }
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

  const orderPage = `${deps.siteUrl}/tickets/order/${order.accessToken}`

  // Free orders (100% codes) don't go through Square.
  if (totals.total === 0) {
    await completeOrder(deps, order.id, { status: 'comp' })
    return { ok: true, redirectUrl: orderPage, orderNumber: order.orderNumber }
  }

  if (deps.mode === 'fake') {
    return { ok: true, redirectUrl: `${deps.siteUrl}/tickets/fake-pay/${order.accessToken}`, orderNumber: order.orderNumber }
  }

  try {
    const link = await deps.square!.createPaymentLink({
      orderNumber: order.orderNumber,
      idempotencyKey: `order-${order.orderNumber}`,
      lines: lines.map((l) => ({ name: `${event.title} – ${l.name}`, quantity: l.quantity, unitPrice: l.unitPrice })),
      discount: totals.discount > 0 ? { name: `Promo ${promo?.code}`, amount: totals.discount } : null,
      bookingFee: totals.bookingFee > 0 ? { perTicket: settings.bookingFeePerTicket, tickets: totals.ticketCount } : null,
      gstRate: settings.gstEnabled ? settings.gstRate : null,
      buyerEmail: email,
      redirectUrl: orderPage,
    })
    // Square does the tax rounding, so its total is what the fan pays.
    const squareTotal = link.total >= 0 ? link.total : totals.total
    await payload.update({
      collection: 'orders',
      id: order.id,
      overrideAccess: true,
      data: {
        total: dollars(squareTotal),
        gst: dollars(settings.gstEnabled ? link.tax : 0),
        square: { paymentLinkId: link.paymentLinkId, paymentLinkUrl: link.url, orderId: link.squareOrderId },
      },
    })
    return { ok: true, redirectUrl: link.url, orderNumber: order.orderNumber }
  } catch (err) {
    payload.logger.error({ err, order: order.orderNumber }, 'Square checkout failed')
    await releaseOrder(payload, order.id)
    return { ok: false, error: "We couldn't reach the payment page. Please try again in a minute." }
  }
}

/** Gives held tickets back and marks the order as not paid. */
export async function releaseOrder(payload: Payload, orderId: number | string) {
  await payload.update({
    collection: 'tickets',
    where: { and: [{ order: { equals: orderId } }, { status: { equals: 'held' } }] },
    data: { status: 'void' },
    overrideAccess: true,
  })
  await payload.update({ collection: 'orders', id: orderId, data: { status: 'expired' }, overrideAccess: true })
}

/**
 * Marks an order paid, turns its held tickets into valid ones and emails them. Safe to call
 * more than once: Square sends several webhooks for one payment, and the return page may get
 * there first. A payment that arrives after the hold timed out is still honoured.
 */
export async function completeOrder(
  deps: TicketingDeps,
  orderId: number | string,
  info: { status?: 'paid' | 'comp'; paymentId?: string; processingFee?: number; receiptUrl?: string } = {},
) {
  const { payload } = deps
  const order = await payload.findByID({ collection: 'orders', id: orderId, depth: 0, overrideAccess: true })
  if (!['pending', 'expired', 'paid', 'comp'].includes(order.status)) return order

  // Flip to paid only from pending/expired, so two webhooks arriving together can't both
  // issue tickets and send the email.
  const flipped = await payload.update({
    collection: 'orders',
    where: { and: [{ id: { equals: orderId } }, { status: { in: ['pending', 'expired'] } }] },
    data: { status: info.status ?? 'paid', paidAt: nowOf(deps).toISOString() },
    overrideAccess: true,
  })
  const firstTime = flipped.docs.length > 0

  const data: Partial<Order> = {}
  if (info.paymentId || info.receiptUrl)
    data.square = { ...order.square, paymentId: info.paymentId ?? order.square?.paymentId, receiptUrl: info.receiptUrl ?? order.square?.receiptUrl }
  if (info.processingFee) data.processingFee = dollars(info.processingFee)
  const updated = Object.keys(data).length
    ? await payload.update({ collection: 'orders', id: orderId, data, overrideAccess: true })
    : await payload.findByID({ collection: 'orders', id: orderId, depth: 0, overrideAccess: true })

  if (firstTime) {
    // An expired checkout's tickets were voided; bring them back since the fan paid.
    await payload.update({
      collection: 'tickets',
      where: { and: [{ order: { equals: orderId } }, { status: { in: ['held', 'void'] } }] },
      data: { status: 'valid' },
      overrideAccess: true,
    })
    await sendTicketsEmail(deps, orderId)
  }
  return updated
}

export async function sendTicketsEmail(deps: TicketingDeps, orderId: number | string) {
  const { payload } = deps
  const order = await payload.findByID({ collection: 'orders', id: orderId, depth: 1, overrideAccess: true, showHiddenFields: true })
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
    event: { title: event.title, date: event.date, venue: event.venue, city: event.city },
    tickets: tickets.map((t) => ({ code: t.code, tierName: (t.tier as TicketTier)?.name ?? 'Ticket' })),
    totalCents: toCents(order.total),
    refundPolicy: settings.refundPolicy,
    supportEmail: settings.supportEmail,
    gstNumber: settings.gstEnabled ? settings.gstNumber : null,
  })
  try {
    await payload.sendEmail({ to: order.buyerEmail, subject: mail.subject, html: mail.html, text: mail.text })
    await payload.update({
      collection: 'orders',
      id: orderId,
      data: { emailSentAt: nowOf(deps).toISOString() },
      overrideAccess: true,
    })
  } catch (err) {
    // The tickets are still valid and on the order page; staff can resend from the admin.
    payload.logger.error({ err, order: order.orderNumber }, 'Ticket email failed')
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

  const paid = payment.amount_money?.amount ?? 0
  if (paid < toCents(order.total)) {
    payload.logger.error({ order: order.orderNumber, paid }, 'Square payment is less than the order total')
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

/** Square webhook: payment.created and payment.updated events. */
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
  let event: { type?: string; data?: { object?: { payment?: SquarePayment } } }
  try {
    event = JSON.parse(req.body)
  } catch {
    return { status: 400, reason: 'bad json' }
  }
  const payment = event.data?.object?.payment
  if (!event.type?.startsWith('payment.') || !payment) return { status: 200, reason: 'ignored' }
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
    depth: 1,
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

/** Door check-in. Optionally limited to one event so a ticket for another night is refused. */
export async function checkInTicket(
  payload: Payload,
  input: { code: string; eventId?: number | string | null; user: Pick<User, 'id'>; now?: Date },
): Promise<CheckInResult> {
  const code = input.code.trim().toUpperCase()
  const { docs } = await payload.find({
    collection: 'tickets',
    where: { code: { equals: code } },
    limit: 1,
    depth: 1,
    overrideAccess: true,
  })
  const ticket = docs[0]
  if (!ticket) return { result: 'invalid', message: 'Not a Cirque ticket.' }
  const who = `${ticket.holderName ?? 'Guest'} · ${(ticket.tier as TicketTier)?.name ?? ''}`
  if (input.eventId && String(idOf(ticket.event)) !== String(input.eventId))
    return { result: 'invalid', message: `Ticket is for another event: ${(ticket.event as Event)?.title ?? ''}` }
  if (ticket.status === 'checked-in')
    return {
      result: 'already',
      ticket,
      message: `Already scanned at ${new Date(ticket.checkedInAt!).toLocaleTimeString('en-CA', { timeZone: 'America/Vancouver', hour: 'numeric', minute: '2-digit' })}. ${who}`,
    }
  if (ticket.status !== 'valid') return { result: 'invalid', message: `Ticket is ${ticket.status === 'void' ? 'void' : 'not paid'}.` }

  // Only flip valid -> checked-in, so two scanners scanning the same code can't both let it in.
  const res = await payload.update({
    collection: 'tickets',
    where: { and: [{ id: { equals: ticket.id } }, { status: { equals: 'valid' } }] },
    data: { status: 'checked-in', checkedInAt: (input.now ?? new Date()).toISOString(), checkedInBy: input.user.id },
    overrideAccess: true,
    depth: 1,
  })
  const updated = res.docs[0]
  if (!updated) return { result: 'already', ticket, message: `Already scanned. ${who}` }
  return { result: 'ok', ticket: updated, message: `Welcome! ${who}` }
}

/** Refunds a paid order in full (for a cancelled event) and voids its tickets. */
export async function refundOrder(deps: TicketingDeps, orderId: number | string, reason: string) {
  const { payload } = deps
  const order = await payload.findByID({ collection: 'orders', id: orderId, depth: 0, overrideAccess: true })
  if (order.status !== 'paid') return { ok: false as const, error: 'Only paid orders can be refunded.' }
  const amount = toCents(order.total) - toCents(order.refundedAmount)
  if (amount <= 0) return { ok: false as const, error: 'Nothing left to refund.' }
  if (deps.mode !== 'fake') {
    if (!deps.square || !order.square?.paymentId) return { ok: false as const, error: 'No Square payment on this order.' }
    await deps.square.refundPayment({
      paymentId: order.square.paymentId,
      amount,
      idempotencyKey: `refund-${order.orderNumber}`,
      reason,
    })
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
      notes: `${order.notes ?? ''}\nRefunded ${dollars(amount)} CAD: ${reason}`.trim(),
    },
  })
  return { ok: true as const, order: updated }
}
