import type { Order } from '@/payload-types'
import { toCents } from '../ticketing/money'
import { splitDiscount } from '../ticketing/square'

const HOUR = 3_600_000

/** The least time anyone gets to buy an offered ticket. With less than this left before the night, nobody new is asked. */
export const MIN_OFFER_MS = HOUR
/** Names and emails on a waitlist are deleted this long after the night. */
export const KEEP_WAITLIST_MS = 30 * 24 * HOUR

/**
 * When an offered ticket goes to the next person: after the hours in Ticketing settings, or a quarter of the time
 * left if that's shorter, so it can still reach someone else before the night. Null when it's too close to ask anyone.
 */
export function offerEnds(now: Date, eventDate: string, hours: number): Date | null {
  const left = new Date(eventDate).getTime() - now.getTime()
  if (left < MIN_OFFER_MS) return null
  return new Date(now.getTime() + Math.max(MIN_OFFER_MS, Math.min(hours * HOUR, left / 4)))
}

/**
 * Square's Canadian price for a card payment online, for when Square hasn't told us the real fee yet.
 * https://squareup.com/ca/en/payments/our-fees
 */
const estimatedFee = (total: number) => (total > 0 ? Math.round(total * 0.028) + 30 : 0)

type Bought = Pick<Order, 'items' | 'subtotal' | 'discount' | 'bookingFee' | 'gst' | 'total' | 'processingFee'>

export type PassOnMoney = {
  /** What the next person pays for the ticket, before any booking fee. All in cents. */
  price: number
  /** What goes back to the first owner's card. */
  payback: number
  /** GST inside the payback. */
  gst: number
  /** Kept from the first owner for the card fee. */
  fee: number
}

/**
 * The money for one ticket of an order. The next person pays its face value. The first owner gets back what
 * they paid for it: a share of any discount comes off, and the booking fee stays with the Cirque. Square keeps
 * its card fee when money goes back, so that comes off too when `ownerPaysFee`, less whatever part the booking
 * fee already covered. Rounded so that passing on every ticket can never return more than was paid.
 * Null when there is nothing to give back, e.g. a free ticket.
 */
export function passOnMoney(order: Bought, tierId: number | string, ownerPaysFee: boolean): PassOnMoney | null {
  const lines = (order.items ?? []).map((i) => ({
    tier: String(i.tier && typeof i.tier === 'object' ? i.tier.id : i.tier),
    quantity: i.quantity ?? 0,
    price: toCents(i.unitPrice),
  }))
  const at = lines.findIndex((l) => l.tier === String(tierId) && l.quantity > 0)
  if (at < 0) return null
  const line = lines[at]
  const discounts = splitDiscount(lines.map((l) => l.price * l.quantity), toCents(order.discount))
  const paid = Math.floor((line.price * line.quantity - discounts[at]) / line.quantity)
  if (paid <= 0) return null

  const tickets = toCents(order.subtotal) - toCents(order.discount)
  const bookingFee = toCents(order.bookingFee)
  const count = lines.reduce((n, l) => n + l.quantity, 0)
  const gst = Math.floor((toCents(order.gst) * paid) / (tickets + bookingFee))
  const cardFee = toCents(order.processingFee) || estimatedFee(toCents(order.total))
  const fee = ownerPaysFee ? Math.max(0, Math.ceil((cardFee * paid) / tickets) - Math.floor(bookingFee / count)) : 0
  const payback = paid + gst - fee
  return payback > 0 ? { price: line.price, payback, gst, fee } : null
}
