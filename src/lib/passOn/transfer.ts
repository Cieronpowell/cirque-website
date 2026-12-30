import type { Payload } from 'payload'

import type { Event, Order, TicketOffer } from '@/payload-types'
import { clearAlert, raiseAlert } from '../alerts'
import { compareAndSetStatus, setColumnsIf } from '../ticketing/cas'
import { newTicketCode } from '../ticketing/codes'
import { orderPageUrl } from '../ticketing/email'
import { toCents } from '../ticketing/money'
import type { TicketingDeps } from '../ticketing/service'
import { isSquareFault, type SquareRefund } from '../ticketing/square'
import { soldEmail } from './email'
import { sendPassOnEmail } from './mail'

export const idOf = (v: unknown): number | null =>
  v == null ? null : Number(typeof v === 'object' ? (v as { id: number }).id : v)

const getOffer = (payload: Payload, id: number): Promise<TicketOffer | null> =>
  payload.findByID({ collection: 'ticket-offers', id, depth: 0, overrideAccess: true, disableErrors: true })

/**
 * Moves a passed-on ticket to the order that paid for it: the same ticket row gets a new code, owner and order
 * in one SQL statement. So the old code stops working at the same instant the new one starts, and the tier's
 * count never changes, which means this can't oversell.
 *
 * Runs when the payment arrives, before the order is marked paid. Safe to call more than once for one order.
 * False when the ticket can't be had any more (it was used at the door, taken back, refunded, or offered to
 * someone else after this order's hold ran out), and then the payment has to go back.
 */
export async function takePassedOnTicket(payload: Payload, order: Order, now: Date): Promise<boolean> {
  const offer = order.passOnOffer ? await getOffer(payload, order.passOnOffer) : null
  if (!offer) return false
  const claimed =
    (offer.status === 'sold' && idOf(offer.buyerOrder) === order.id) ||
    // From here the first owner can't take it back and nobody else can be offered it.
    (await setColumnsIf(payload, 'ticket-offers', offer.id, { status: 'promised', buyerOrder: order.id }, { status: 'sold', soldAt: now.toISOString() }))
  // Another message about the same payment may have claimed it since we looked.
  if (!claimed) {
    const again = await getOffer(payload, offer.id)
    if (again?.status !== 'sold' || idOf(again.buyerOrder) !== order.id) return false
  }

  const ticketId = idOf(offer.ticket)!
  const ticket = await payload.findByID({ collection: 'tickets', id: ticketId, depth: 0, overrideAccess: true })
  if (idOf(ticket.order) !== order.id) {
    // Kept before the move, so a door scan of the old code always finds the reason.
    await setColumnsIf(payload, 'ticket-offers', offer.id, { status: 'sold', oldCode: null }, { oldCode: ticket.code })
    const moved = await setColumnsIf(
      payload,
      'tickets',
      ticketId,
      { status: 'valid', order: idOf(offer.sellerOrder) },
      { code: newTicketCode(), order: order.id, holderName: order.buyerName },
    )
    if (!moved) {
      const after = await payload.findByID({ collection: 'tickets', id: ticketId, depth: 0, overrideAccess: true })
      if (idOf(after.order) !== order.id) {
        await setColumnsIf(payload, 'ticket-offers', offer.id, { status: 'sold', buyerOrder: order.id }, { status: 'withdrawn', buyerOrder: null, oldCode: null })
        // Not their fault, so they keep their place in line.
        if (offer.promisedTo) await compareAndSetStatus(payload, 'waitlist', idOf(offer.promisedTo)!, ['offered'], { status: 'waiting' })
        return false
      }
    }
  }
  await setColumnsIf(payload, 'ticket-offers', offer.id, { movedAt: null }, { movedAt: now.toISOString() })
  if (offer.promisedTo) await compareAndSetStatus(payload, 'waitlist', idOf(offer.promisedTo)!, ['offered', 'waiting'], { status: 'bought' })
  return true
}

/** Adds a refund to an order's total once, however many times it's called and whatever Square's webhook does meanwhile. */
async function countRefund(payload: Payload, orderId: number, refund: Pick<SquareRefund, 'id' | 'status'>, amount: number, now: Date) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const order = await payload.findByID({ collection: 'orders', id: orderId, depth: 0, overrideAccess: true })
    const seen = (order.refund?.seenIds ?? '').split(',').filter(Boolean)
    if (seen.includes(refund.id)) return
    const { totalDocs: left } = await payload.count({
      collection: 'tickets',
      where: { and: [{ order: { equals: orderId } }, { status: { in: ['valid', 'checked-in'] } }] },
      overrideAccess: true,
    })
    const refunded = toCents(order.refundedAmount) + amount
    const counted = await setColumnsIf(payload, 'orders', orderId, { refund_seenIds: order.refund?.seenIds || null }, {
      refundedAmount: refunded / 100,
      refundedAt: now.toISOString(),
      status: order.status === 'paid' && !left && refunded >= toCents(order.total) ? 'refunded' : order.status,
      refund_refundId: refund.id,
      refund_status: refund.status,
      refund_seenIds: [...seen, refund.id].join(','),
      notes: `${order.notes ?? ''}\nPassed on a ticket. ${amount / 100} CAD sent back.`.trim(),
    })
    if (counted) return
  }
  throw new Error(`Order ${orderId} kept changing while counting refund ${refund.id}`)
}

const alertKey = (offer: Pick<TicketOffer, 'id'>) => `pass-on:${offer.id}`

/**
 * Sends the first owner their money, once the ticket has moved to someone who paid for it. Safe to repeat: Square
 * answers the same key with the same refund. If Square can't be reached it's left for the hourly job to try again.
 */
export async function payFirstOwner(deps: TicketingDeps, offerId: number, now = deps.now?.() ?? new Date()): Promise<void> {
  const { payload } = deps
  const offer = await getOffer(payload, offerId)
  if (!offer || offer.status !== 'sold' || !offer.movedAt || offer.paybackStatus) return
  const order = await payload.findByID({ collection: 'orders', id: idOf(offer.sellerOrder)!, depth: 1, overrideAccess: true, showHiddenFields: true })
  const amount = toCents(offer.payback)
  const failed = async (why: string, err?: unknown) => {
    await setColumnsIf(payload, 'ticket-offers', offer.id, { paybackStatus: null }, { paybackStatus: 'failed' })
    await raiseAlert(payload, {
      kind: 'refund',
      key: alertKey(offer),
      title: `Order ${order.orderNumber}: money for a passed-on ticket didn't go back`,
      detail: `${why} ${order.buyerEmail} is owed ${amount / 100} CAD. Send it from the payment in Square.`,
      err,
      link: `/admin/collections/orders/${order.id}`,
    })
  }

  let refund: Pick<SquareRefund, 'id' | 'status'>
  if (deps.mode === 'fake') refund = { id: `FAKE-PASS-ON-${offer.id}`, status: 'COMPLETED' }
  else {
    try {
      if (!deps.square) throw new Error('Square is switched off')
      if (!order.square?.paymentId) return await failed('There is no Square payment on the order.')
      refund = await deps.square.refundPayment({
        paymentId: order.square.paymentId,
        amount,
        idempotencyKey: `pass-on-${order.orderNumber}-${offer.id}`,
        reason: 'Ticket passed on to someone else',
      })
    } catch (err) {
      payload.logger.error({ err, order: order.orderNumber, offer: offer.id }, 'Refund for a passed-on ticket failed')
      if (!isSquareFault(err)) return await failed('Square refused the refund.', err)
      return raiseAlert(payload, {
        kind: 'refund',
        key: alertKey(offer),
        title: `Order ${order.orderNumber}: money for a passed-on ticket hasn't gone back yet`,
        detail: `The site tries again every hour. ${order.buyerEmail} is owed ${amount / 100} CAD.`,
        err,
        link: `/admin/collections/orders/${order.id}`,
      })
    }
    if (refund.status === 'REJECTED' || refund.status === 'FAILED') return await failed('Square refused the refund.')
  }

  await countRefund(payload, order.id, refund, amount, now)
  if (!(await setColumnsIf(payload, 'ticket-offers', offer.id, { paybackStatus: null }, { paybackStatus: 'sent' }))) return
  await clearAlert(payload, alertKey(offer))
  await sendPassOnEmail(
    payload,
    order.buyerEmail,
    soldEmail({ name: order.buyerName, event: order.event as Event, payback: amount, orderNumber: order.orderNumber, link: orderPageUrl(deps.siteUrl, order.accessToken) }),
    'The money has gone back, but they have not been told that their ticket was passed on and no longer works. Email them yourself.',
  )
}
