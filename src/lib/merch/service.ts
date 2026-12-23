import type { Payload, Where } from 'payload'

import type { Event, Merch, MerchOrder } from '@/payload-types'
import { DEFAULT_MERCH_POLICY, DEFAULT_PICKUP_NOTE } from '../../globals/MerchSettings'
import { clearAlert, raiseAlert } from '../alerts'
import { merchEmailKey } from '../alerts/missedEmails'
import { refundFailedAlert } from '../alerts/refunds'
import { upcomingWhere } from '../eventQueries'
import { isFeatureOn } from '../featureFlags'
import { formatEventDateTime } from '../format'
import { compareAndSetStatus, setColumns, setColumnsIf } from '../ticketing/cas'
import { chargeCard } from '../ticketing/charge'
import { newAccessToken, randomCode } from '../ticketing/codes'
import { hashIp } from '../ticketing/hash'
import { toCents } from '../ticketing/money'
import type { PayResult, TicketingDeps } from '../ticketing/service'
import { getTicketingSettings } from '../ticketing/settings'
import { processingFeeOf, type SquarePayment, type SquareRefund } from '../ticketing/square'
import { locationOf } from '../venues'
import { addressLine, checkAddress, type Address, type AddressField } from './address'
import { MAX_PER_LINE, merchTotals, parseCart } from './cart'
import { lineLabel, merchEmail, merchOrderUrl } from './email'
import { inShop, leftOf, setItemSize, soldBySize } from './stock'

const nowOf = (deps: Pick<TicketingDeps, 'now'>) => (deps.now ? deps.now() : new Date())
const dollars = (cents: number) => cents / 100
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const addNote = (order: Pick<MerchOrder, 'notes'>, note: string) => `${order.notes ?? ''}\n${note}`.trim()

/** Unpaid merch checkouts one person (email) or one address may have open at once. */
export const MAX_LIVE_PER_EMAIL = 1
export const MAX_LIVE_PER_IP = 3

/** Merch settings, with GST, hold time and the support email shared with ticketing. */
export async function getMerchSettings(payload: Payload) {
  const [m, t] = await Promise.all([
    payload.findGlobal({ slug: 'merch-settings', overrideAccess: true }),
    getTicketingSettings(payload),
  ])
  return {
    pickupNote: m.pickupNote?.trim() || DEFAULT_PICKUP_NOTE,
    policy: m.policy?.trim() || DEFAULT_MERCH_POLICY,
    shippingEnabled: Boolean(m.shippingEnabled),
    /** cents */
    shippingPrice: toCents(m.shippingPrice),
    holdMinutes: t.holdMinutes,
    supportEmail: t.supportEmail,
    gstEnabled: t.gstEnabled,
    gstRate: t.gstRate,
    gstNumber: t.gstNumber,
  }
}

/** Announced events someone can collect their order at, soonest first. */
export async function pickupEvents(payload: Payload, now = new Date()): Promise<Event[]> {
  const { docs } = await payload.find({
    collection: 'events',
    where: { and: [{ _status: { equals: 'published' } }, upcomingWhere(now)] },
    sort: 'date',
    limit: 10,
    depth: 1,
    joins: false,
    overrideAccess: false,
  })
  return docs
}

export type MerchCheckoutInput = {
  /** The cart as the browser sent it. */
  cart: unknown
  name: unknown
  email: unknown
  delivery: unknown
  pickupEventId?: unknown
  address?: Partial<Record<AddressField, unknown>>
  acceptPolicy: boolean
  ip?: string | null
}

export type MerchField = 'cart' | 'name' | 'email' | 'pickupEventId' | 'acceptPolicy' | AddressField

export type MerchCheckoutResult =
  | { ok: true; token: string; orderNumber: string; total: number; expiresAt: string }
  | { ok: false; error: string; field?: MerchField }

/**
 * Starts a merch checkout: checks the request, holds the stock, and makes the Square order the card
 * form pays for. As with tickets there are no database transactions on D1, so the order is written
 * first and the stock counted again; if that went over, the order is released. Two people racing for
 * the last one can both be turned away, but it can never be sold twice.
 */
export async function startMerchCheckout(deps: TicketingDeps, input: MerchCheckoutInput): Promise<MerchCheckoutResult> {
  const { payload } = deps
  const now = nowOf(deps)
  // Checked here only: a checkout already holding stock when the shop is switched off can still be paid for.
  if (deps.mode === 'off' || !(await isFeatureOn(payload, 'merchShop'))) return { ok: false, error: 'The shop is not open yet.' }

  const cart = parseCart(input.cart)
  if (!cart.length) return { ok: false, error: 'Your cart is empty.', field: 'cart' }
  const name = typeof input.name === 'string' ? input.name.trim().slice(0, 120) : ''
  if (!name) return { ok: false, error: 'Please enter your name.', field: 'name' }
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : ''
  if (email.length > 254 || !EMAIL_RE.test(email)) return { ok: false, error: 'Please enter a valid email address.', field: 'email' }

  const settings = await getMerchSettings(payload)
  const ship = input.delivery === 'ship'
  let address: Address | undefined
  let event: Event | undefined
  if (ship) {
    if (!settings.shippingEnabled) return { ok: false, error: "We don't deliver at the moment. Please pick an event to collect at.", field: 'pickupEventId' }
    const checked = checkAddress(input.address)
    if (!checked.ok) return checked
    address = checked.address
  } else {
    event = (await pickupEvents(payload, now)).find((e) => String(e.id) === String(input.pickupEventId ?? ''))
    if (!event) return { ok: false, error: 'Please pick an event to collect your order at.', field: 'pickupEventId' }
  }
  if (!input.acceptPolicy) return { ok: false, error: 'Please accept the returns policy.', field: 'acceptPolicy' }

  await expireStaleMerchOrders(payload, now)
  const ipHash = input.ip ? await hashIp(input.ip) : null
  const live = async (extra: Where) =>
    (
      await payload.count({
        collection: 'merch-orders',
        where: { and: [{ status: { equals: 'pending' } }, { expiresAt: { greater_than: now.toISOString() } }, extra] },
        overrideAccess: true,
      })
    ).totalDocs
  if ((await live({ buyerEmail: { equals: email } })) >= MAX_LIVE_PER_EMAIL || (ipHash && (await live({ ipHash: { equals: ipHash } })) >= MAX_LIVE_PER_IP))
    return { ok: false, error: `You already have an order waiting for payment. Finish it, or try again in ${settings.holdMinutes} minutes.` }

  const productIds = [...new Set(cart.map((l) => Number(l.productId)))]
  const { docs: products } = await payload.find({
    collection: 'merch',
    where: { id: { in: productIds } },
    pagination: false,
    depth: 0,
    overrideAccess: true,
  })
  const byId = new Map<string, Merch>(products.map((p) => [String(p.id), p]))
  const sold = await soldBySize(payload, productIds, now)
  const lines: Array<{ product: Merch; size: (typeof cart)[number]['size']; quantity: number }> = []
  for (const l of cart) {
    const product = byId.get(l.productId)
    if (!product || !inShop(product)) return { ok: false, error: 'Something in your cart is no longer for sale. Please check it and try again.', field: 'cart' }
    const label = l.size === 'One size' ? product.name : `${product.name} (${l.size})`
    const left = leftOf(product, l.size, sold)
    if (left <= 0) return { ok: false, error: `Sorry, ${label} is sold out.`, field: 'cart' }
    if (l.quantity > left) return { ok: false, error: `Only ${left} left of ${label}.`, field: 'cart' }
    if (l.quantity > MAX_PER_LINE) return { ok: false, error: `You can buy up to ${MAX_PER_LINE} of one item.`, field: 'cart' }
    lines.push({ product, size: l.size, quantity: l.quantity })
  }

  const totals = merchTotals(
    lines.map((l) => ({ price: toCents(l.product.price), quantity: l.quantity })),
    { ...settings, shipping: ship ? settings.shippingPrice : 0 },
  )
  const expiresAt = new Date(now.getTime() + settings.holdMinutes * 60_000).toISOString()
  const order = await payload.create({
    collection: 'merch-orders',
    overrideAccess: true,
    data: {
      orderNumber: `CM-${randomCode(6)}`,
      accessToken: newAccessToken(),
      status: 'pending',
      handover: 'waiting',
      summary: lines.map((l) => lineLabel({ name: l.product.name, size: l.size, quantity: l.quantity })).join(', '),
      buyerName: name,
      buyerEmail: email,
      delivery: ship ? 'ship' : 'pickup',
      pickupEvent: event?.id,
      address,
      items: lines.map((l) => ({
        product: l.product.id,
        name: l.product.name,
        size: l.size,
        quantity: l.quantity,
        unitPrice: l.product.price,
      })),
      subtotal: dollars(totals.subtotal),
      shipping: dollars(totals.shipping),
      gst: dollars(totals.gst),
      total: dollars(totals.total),
      expiresAt,
      ipHash: ipHash ?? undefined,
    },
  })

  // The count now includes this order. If it went over, someone else got there first.
  const after = await soldBySize(payload, productIds, now)
  const over = lines.find((l) => leftOf(l.product, l.size, after) < 0)
  if (over) {
    await releaseMerchOrder(payload, order.id)
    return { ok: false, error: `Sorry, ${over.product.name} just sold out in that size.`, field: 'cart' }
  }

  const pay = { ok: true as const, token: order.accessToken!, orderNumber: order.orderNumber, expiresAt }
  if (deps.mode === 'fake') return { ...pay, total: totals.total }

  try {
    const sq = await deps.square!.createOrder({
      orderNumber: order.orderNumber,
      idempotencyKey: `order-${order.orderNumber}`,
      lines: [
        ...lines.map((l) => ({
          name: l.size === 'One size' ? l.product.name : `${l.product.name} (${l.size})`,
          quantity: l.quantity,
          unitPrice: toCents(l.product.price),
        })),
        ...(totals.shipping > 0 ? [{ name: 'Delivery', quantity: 1, unitPrice: totals.shipping }] : []),
      ],
      gstRate: settings.gstEnabled ? settings.gstRate : null,
      buyerEmail: email,
    })
    // Square does the tax rounding, so its total is what's charged. Without tax it must match ours.
    const squareTotal = sq.total >= 0 ? sq.total : totals.total
    if (!settings.gstEnabled && squareTotal !== totals.total)
      throw new Error(`Square total ${squareTotal} does not match order total ${totals.total}`)
    await setColumns(payload, 'merch-orders', order.id, {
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
      title: 'Merch checkout is not working',
      detail: 'Square refused to start a payment, so fans were asked to try again. If this keeps happening, check Square\'s status page and the Square keys.',
      err,
    })
    await releaseMerchOrder(payload, order.id)
    return { ok: false, error: "We couldn't reach the payment system. Please try again in a minute." }
  }
}

/** Charges the card token from the card form for an order startMerchCheckout is holding. */
export async function payMerchOrder(deps: TicketingDeps, input: { token: string; sourceId: string }): Promise<PayResult> {
  const { payload } = deps
  const order = await findMerchOrderByToken(payload, input.token)
  if (!order) return { ok: false, error: 'We could not find that order. Please start again.', startAgain: true }
  const redirectUrl = merchOrderUrl(deps.siteUrl, input.token)
  if (order.status === 'paid') return { ok: true, redirectUrl }
  if (order.status !== 'pending' || !order.expiresAt || new Date(order.expiresAt) <= nowOf(deps)) {
    await releaseMerchOrder(payload, order.id)
    return { ok: false, error: 'Your order was only held for a few minutes. Please check your cart and try again.', startAgain: true }
  }
  const sourceId = input.sourceId.trim()
  if (!sourceId || sourceId.length > 512) return { ok: false, error: 'Please enter your card details.' }

  if (deps.mode === 'fake') {
    if (sourceId !== 'fake-ok') return { ok: false, error: 'Your card was declined. Please try another card.' }
    await completeMerchOrder(deps, order.id, { paymentId: `FAKE-${order.orderNumber}` })
    return { ok: true, redirectUrl }
  }
  if (!deps.square || !order.square?.orderId) return { ok: false, error: 'The shop is not open yet.' }

  const charge = await chargeCard(deps.square, payload, {
    sourceId,
    amount: toCents(order.total),
    squareOrderId: order.square.orderId,
    orderNumber: order.orderNumber,
    buyerEmail: order.buyerEmail,
  })
  if (!charge.ok) return charge
  // The card may have been charged, so never ask to pay again. The order page and the webhook finish it if this fails.
  try {
    await applyMerchPayment(deps, charge.payment)
  } catch (err) {
    payload.logger.error({ err, order: order.orderNumber, payment: charge.payment.id }, 'Card charged but the merch order was not completed yet')
    await raiseAlert(payload, {
      kind: 'payment',
      key: `charged:${order.orderNumber}`,
      title: `Order ${order.orderNumber}: the card was charged but the order isn't finished`,
      detail: `This usually sorts itself out within a few minutes. Open the order: if it still isn't Paid, find payment ${charge.payment.id} in Square and refund it.`,
      err,
      link: `/admin/collections/merch-orders/${order.id}`,
    })
  }
  return { ok: true, redirectUrl }
}

/** Gives held stock back: only paid orders and unexpired unpaid ones count against stock. */
export async function releaseMerchOrder(payload: Payload, orderId: number | string) {
  await compareAndSetStatus(payload, 'merch-orders', orderId, ['pending'], { status: 'expired' })
}

export async function expireStaleMerchOrders(payload: Payload, now: Date) {
  const { docs } = await payload.find({
    collection: 'merch-orders',
    where: { and: [{ status: { equals: 'pending' } }, { expiresAt: { less_than: now.toISOString() } }] },
    limit: 50,
    depth: 0,
    overrideAccess: true,
  })
  for (const o of docs) await releaseMerchOrder(payload, o.id)
}

type PaymentInfo = { paymentId?: string; processingFee?: number; receiptUrl?: string }

/**
 * Marks an order paid and emails the buyer. Safe to call more than once: only the call that flips
 * the status sends the email. A payment that lands after the hold ran out is honoured if the stock
 * is still there, and refunded if it isn't.
 */
export async function completeMerchOrder(deps: TicketingDeps, orderId: number | string, info: PaymentInfo = {}) {
  const { payload } = deps
  const now = nowOf(deps)
  const order = await payload.findByID({ collection: 'merch-orders', id: orderId, depth: 0, overrideAccess: true })
  const unpaid = order.status === 'pending' || order.status === 'expired'
  const late = unpaid && (order.status === 'expired' || (order.expiresAt != null && new Date(order.expiresAt) <= now))
  const firstTime = unpaid
    ? await compareAndSetStatus(payload, 'merch-orders', orderId, ['pending', 'expired'], { status: 'paid', paidAt: now.toISOString() })
    : false
  // A late order wasn't holding stock. As at checkout, count again now that it's written, so two late ones can't share the last item.
  if (firstTime && late && (await isOversold(payload, order, now))) return refundLateMerchPayment(deps, order, info)
  const cols: Record<string, unknown> = {}
  if (info.paymentId) cols.square_paymentId = info.paymentId
  if (info.receiptUrl) cols.square_receiptUrl = info.receiptUrl
  if (info.processingFee) cols.processingFee = dollars(info.processingFee)
  if (Object.keys(cols).length) await setColumns(payload, 'merch-orders', orderId, cols)
  if (firstTime) await sendMerchEmail(deps, orderId)
}

/** Whether more has been sold than there is of anything in a paid order. Items since deleted count as gone. */
async function isOversold(payload: Payload, order: MerchOrder, now: Date) {
  const ids = (order.items ?? []).map((i) => i.product).filter((id): id is number => typeof id === 'number')
  if (ids.length !== (order.items?.length ?? 0)) return true
  const { docs } = await payload.find({ collection: 'merch', where: { id: { in: ids } }, pagination: false, depth: 0, overrideAccess: true })
  const sold = await soldBySize(payload, [...new Set(ids)], now)
  return (order.items ?? []).some((i) => {
    const product = docs.find((p) => p.id === i.product)
    return !product || leftOf(product, i.size ?? '', sold) < 0
  })
}

async function refundLateMerchPayment(deps: TicketingDeps, order: MerchOrder, info: PaymentInfo) {
  const { payload } = deps
  const at = nowOf(deps).toISOString()
  // Only one caller gets to refund.
  if (!(await compareAndSetStatus(payload, 'merch-orders', order.id, ['paid'], { status: 'refunded', refundedAt: at }))) return
  const amount = toCents(order.total)
  let refund: { id?: string; status?: string } = {}
  let note = `Paid after the hold ran out and the stock had sold. Refunded ${dollars(amount)} CAD automatically.`
  try {
    if (deps.square && info.paymentId) {
      refund = await deps.square.refundPayment({
        paymentId: info.paymentId,
        amount,
        idempotencyKey: `late-${order.orderNumber}`,
        reason: 'Merch sold out before payment completed',
      })
    }
  } catch (err) {
    payload.logger.error({ err, order: order.orderNumber }, 'Automatic refund failed')
    await raiseAlert(payload, refundFailedAlert('merch-orders', order, 'It sold out before the payment arrived, so the money has to go back.', err))
    note = `Paid after the hold ran out and the stock had sold. AUTOMATIC REFUND FAILED: refund ${dollars(amount)} CAD in Square.`
    refund = { status: 'FAILED' }
  }
  const failed = refund.status === 'FAILED'
  await setColumns(payload, 'merch-orders', order.id, {
    refundedAmount: dollars(amount),
    processingFee: info.processingFee ? dollars(info.processingFee) : order.processingFee,
    square_paymentId: info.paymentId ?? order.square?.paymentId,
    square_receiptUrl: info.receiptUrl ?? order.square?.receiptUrl,
    refund_refundId: refund.id,
    refund_status: refund.status,
    refund_seenIds: refund.id,
    notes: addNote(order, note),
  })
  try {
    await payload.sendEmail({
      to: order.buyerEmail,
      subject: `Sorry, your merch sold out (${order.orderNumber})`,
      text: `Hi ${order.buyerName},\n\nYour payment came through after your order's hold ran out, and what you picked had sold out in the meantime. ${
        failed ? 'We owe you a full refund and will send it as soon as we can.' : "We've refunded your payment in full; it can take a few days to show on your card."
      }\n\nSorry about that. The Cirque`,
    })
  } catch (err) {
    payload.logger.error({ err, order: order.orderNumber }, 'Sold-out email failed')
    await raiseAlert(payload, {
      kind: 'email',
      key: `sold-out-email:${order.orderNumber}`,
      title: `Order ${order.orderNumber}: the "sorry, it sold out" email failed`,
      detail: `${order.buyerEmail} paid too late and doesn't know the order was cancelled. Email them yourself.`,
      err,
      link: `/admin/collections/merch-orders/${order.id}`,
    })
  }
}

/** Where and when to collect an order, for the order page and the email. Null when it's shipped or the event is gone. */
export function pickupOf(order: Pick<MerchOrder, 'delivery' | 'pickupEvent'>, note: string) {
  const e = order.pickupEvent
  if (order.delivery === 'ship' || !e || typeof e !== 'object') return null
  return { event: e.title, when: formatEventDateTime(e.date), where: locationOf(e), note }
}

export async function sendMerchEmail(deps: TicketingDeps, orderId: number | string): Promise<{ ok: true } | { ok: false; error: string }> {
  const { payload } = deps
  const order = await payload.findByID({ collection: 'merch-orders', id: orderId, depth: 2, overrideAccess: true, showHiddenFields: true })
  if (order.status !== 'paid') return { ok: false, error: 'Only paid orders have a confirmation to send.' }
  const settings = await getMerchSettings(payload)
  const mail = merchEmail({
    siteUrl: deps.siteUrl,
    orderNumber: order.orderNumber,
    accessToken: order.accessToken,
    buyerName: order.buyerName,
    items: (order.items ?? []).map((i) => ({ name: i.name ?? '', size: i.size ?? '', quantity: i.quantity ?? 0, unitPrice: toCents(i.unitPrice) })),
    shipping: toCents(order.shipping),
    totalCents: toCents(order.total),
    // An event that was since removed still needs an answer, so fall back to a plain note.
    pickup: order.delivery === 'ship' ? null : (pickupOf(order, settings.pickupNote) ?? { event: "We'll email you about where to collect it.", when: '', where: '', note: '' }),
    shipTo: addressLine(order.address),
    policy: settings.policy,
    supportEmail: settings.supportEmail,
    gstNumber: settings.gstEnabled ? settings.gstNumber : null,
  })
  try {
    await payload.sendEmail({ to: order.buyerEmail, ...mail, ...(settings.supportEmail ? { replyTo: settings.supportEmail } : {}) })
    await setColumns(payload, 'merch-orders', orderId, { emailSentAt: nowOf(deps).toISOString() })
    await clearAlert(payload, merchEmailKey(order.orderNumber))
    return { ok: true }
  } catch (err) {
    payload.logger.error({ err, order: order.orderNumber }, 'Merch email failed')
    await raiseAlert(payload, {
      kind: 'email',
      key: merchEmailKey(order.orderNumber),
      title: `Order ${order.orderNumber}: the merch confirmation email failed`,
      detail: `${order.buyerEmail} has paid but has had no email. Open the order and press the resend button.`,
      err,
      link: `/admin/collections/merch-orders/${order.id}`,
    })
    return { ok: false, error: `The email could not be sent: ${(err as Error).message || 'unknown error'}` }
  }
}

/** Finds the merch order for a Square payment and completes it if the amount matches. Null when it isn't a merch order. */
export async function applyMerchPayment(deps: TicketingDeps, payment: SquarePayment): Promise<string | null> {
  const { payload } = deps
  if (!payment.order_id) return null
  const order = await findOne(payload, { 'square.orderId': { equals: payment.order_id } })
  if (!order) return null
  if (payment.status !== 'COMPLETED') return `payment ${payment.status}`
  const location = process.env.SQUARE_LOCATION_ID
  if (location && payment.location_id && payment.location_id !== location) {
    payload.logger.error({ order: order.orderNumber, location: payment.location_id }, 'Square payment is for another location')
    await raiseAlert(payload, {
      kind: 'payment',
      key: `payment-location:${order.orderNumber}`,
      title: `Order ${order.orderNumber}: paid at a different Square location`,
      detail: `Payment ${payment.id} did not count, so the buyer has nothing. Check the location in Square and the site's Square keys.`,
      link: `/admin/collections/merch-orders/${order.id}`,
    })
    return 'wrong location'
  }
  const paid = payment.amount_money?.currency === 'CAD' ? (payment.amount_money.amount ?? 0) : 0
  if (paid < toCents(order.total)) {
    payload.logger.error({ order: order.orderNumber, paid }, 'Square payment is less than the order total')
    await raiseAlert(payload, {
      kind: 'payment',
      key: `payment-short:${order.orderNumber}`,
      title: `Order ${order.orderNumber}: Square took less than the total`,
      detail: `Payment ${payment.id} was ${dollars(paid)} CAD and the order is ${order.total} CAD, so the buyer has nothing yet. Check it in Square.`,
      link: `/admin/collections/merch-orders/${order.id}`,
    })
    await setColumns(payload, 'merch-orders', order.id, {
      notes: addNote(order, `Square payment ${payment.id} was ${dollars(paid)} CAD, less than the order total. Check before handing over.`),
    })
    return 'amount mismatch'
  }
  await completeMerchOrder(deps, order.id, { paymentId: payment.id, processingFee: processingFeeOf(payment), receiptUrl: payment.receipt_url })
  return 'completed'
}

/** Keeps merch orders in step with refunds, ours and ones made in the Square Dashboard. Null when it isn't a merch order. */
export async function applyMerchRefund(deps: TicketingDeps, refund: SquareRefund, attempt = 0): Promise<string | null> {
  const { payload } = deps
  if (!refund.payment_id) return null
  const order = await findOne(payload, { 'square.paymentId': { equals: refund.payment_id } })
  if (!order) return null
  const seen = (order.refund?.seenIds ?? '').split(',').filter(Boolean)
  const ours = order.refund?.refundId === refund.id

  if (refund.status === 'REJECTED' || refund.status === 'FAILED') {
    await setColumns(payload, 'merch-orders', order.id, {
      refund_refundId: refund.id,
      refund_status: refund.status,
      notes: addNote(order, `Square refund ${refund.id} ${refund.status}. Check Square.`),
    })
    await raiseAlert(payload, refundFailedAlert('merch-orders', order, `Square says refund ${refund.id} was ${refund.status!.toLowerCase()}.`))
    return `refund ${refund.status.toLowerCase()}`
  }
  if (refund.status !== 'COMPLETED' || seen.includes(refund.id)) {
    if (ours) await setColumns(payload, 'merch-orders', order.id, { refund_status: refund.status })
    return refund.status === 'COMPLETED' ? 'refund already counted' : 'refund pending'
  }

  const refunded = toCents(order.refundedAmount) + (refund.amount_money?.amount ?? 0)
  const full = refunded >= toCents(order.total)
  // Count it only if no other delivery counted a refund since we read the order.
  const counted = await setColumnsIf(payload, 'merch-orders', order.id, { refund_seenIds: order.refund?.seenIds || null }, {
    refundedAmount: dollars(refunded),
    refundedAt: nowOf(deps).toISOString(),
    status: full ? 'refunded' : order.status,
    refund_refundId: refund.id,
    refund_status: refund.status,
    refund_seenIds: [...seen, refund.id].join(','),
    notes: addNote(order, `Refunded ${dollars(refund.amount_money?.amount ?? 0)} CAD in Square.`),
  })
  if (!counted) {
    if (attempt >= 5) throw new Error(`Merch order ${order.id} kept changing while counting refund ${refund.id}`)
    return applyMerchRefund(deps, refund, attempt + 1)
  }
  return full ? 'refunded' : 'partly refunded'
}

/** When a buyer lands on the order page before the webhook, ask Square directly. */
export async function syncMerchOrder(deps: TicketingDeps, order: MerchOrder) {
  if ((order.status !== 'pending' && order.status !== 'expired') || !deps.square || !order.square?.orderId) return
  try {
    const sq = await deps.square.getOrder(order.square.orderId)
    const paymentId = sq.tenders?.find((t) => t.payment_id)?.payment_id
    if (paymentId) await applyMerchPayment(deps, await deps.square.getPayment(paymentId))
  } catch (err) {
    deps.payload.logger.warn({ err, order: order.orderNumber }, 'Could not check merch order with Square')
  }
}

async function findOne(payload: Payload, where: Where, depth = 0) {
  const { docs } = await payload.find({ collection: 'merch-orders', where, limit: 1, depth, overrideAccess: true })
  return docs[0] ?? null
}

export async function findMerchOrderByToken(payload: Payload, token: string) {
  // 2 so the pickup event's venue comes with it.
  return /^[A-Z2-9]{32}$/.test(token) ? findOne(payload, { accessToken: { equals: token } }, 2) : null
}

/** Refunds a paid order in full. Its stock goes back on sale by itself, since refunded orders don't count. */
export async function refundMerchOrder(deps: TicketingDeps, orderId: number | string, reason: string) {
  const { payload } = deps
  const order = await payload.findByID({ collection: 'merch-orders', id: orderId, depth: 0, overrideAccess: true })
  if (order.status !== 'paid') return { ok: false as const, error: 'Only paid orders can be refunded.' }
  const amount = toCents(order.total) - toCents(order.refundedAmount)
  if (amount <= 0) return { ok: false as const, error: 'Nothing left to refund.' }
  let refund: { id?: string; status?: string } = { status: 'COMPLETED' }
  if (deps.mode !== 'fake') {
    if (!deps.square || !order.square?.paymentId) return { ok: false as const, error: 'No Square payment on this order.' }
    refund = await deps.square.refundPayment({
      paymentId: order.square.paymentId,
      amount,
      // New key per attempt, so a retry isn't answered from Square's cache. Square itself refuses to refund more than was paid.
      idempotencyKey: `refund-${order.orderNumber}-${nowOf(deps).getTime()}`,
      reason,
    })
  }
  if (refund.status === 'REJECTED' || refund.status === 'FAILED') return { ok: false as const, error: 'Square refused the refund. Check the payment in Square.' }
  await setColumns(payload, 'merch-orders', orderId, {
    status: 'refunded',
    refundedAmount: order.total,
    refundedAt: nowOf(deps).toISOString(),
    refund_refundId: refund.id,
    refund_status: refund.status,
    refund_seenIds: [...(order.refund?.seenIds ?? '').split(',').filter(Boolean), refund.id].filter(Boolean).join(','),
    notes: addNote(order, `Refund of ${dollars(amount)} CAD requested: ${reason}`),
  })
  return { ok: true as const }
}

/** Swaps one line of a paid order for another size of the same item at the same price, if it's in stock. */
export async function swapSize(payload: Payload, orderId: number | string, itemId: string, size: string, now = new Date()) {
  const order = await payload.findByID({ collection: 'merch-orders', id: orderId, depth: 0, overrideAccess: true })
  if (order.status !== 'paid') return { ok: false as const, error: 'Only paid orders can be changed.' }
  const item = order.items?.find((i) => i.id === itemId)
  if (!item?.size || typeof item.product !== 'number') return { ok: false as const, error: 'That item is no longer in the shop.' }
  if (item.size === size) return { ok: false as const, error: `It is already size ${size}.` }
  const product = await payload.findByID({ collection: 'merch', id: item.product, depth: 0, overrideAccess: true, disableErrors: true })
  if (!product?.stock?.some((s) => s.size === size)) return { ok: false as const, error: `There is no size ${size} of ${item.name}.` }

  // Written first and counted after, as at checkout. The old size goes back on sale by itself.
  if (!(await setItemSize(payload, itemId, item.size, size))) return { ok: false as const, error: 'Someone just changed this order. Please reload.' }
  if (leftOf(product, size, await soldBySize(payload, [product.id], now)) < 0) {
    await setItemSize(payload, itemId, size, item.size)
    return { ok: false as const, error: `Not enough ${item.name} left in ${size}.` }
  }
  const items = order.items!.map((i) => (i.id === itemId ? { ...i, size } : i))
  await setColumns(payload, 'merch-orders', orderId, {
    summary: items.map((i) => lineLabel({ name: i.name ?? '', size: i.size ?? '', quantity: i.quantity ?? 0 })).join(', '),
    notes: addNote(order, `Swapped ${item.name} from ${item.size} to ${size}.`),
  })
  return { ok: true as const }
}

/** Marks a paid order as picked up or delivered, or puts it back. */
export async function setHandover(payload: Payload, orderId: number | string, done: boolean) {
  const order = await payload.findByID({ collection: 'merch-orders', id: orderId, depth: 0, overrideAccess: true })
  if (done && order.status !== 'paid') return { ok: false as const, error: 'Only paid orders can be handed over.' }
  await setColumns(payload, 'merch-orders', orderId, { handover: done ? 'done' : 'waiting' })
  return { ok: true as const }
}
