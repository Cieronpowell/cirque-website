export type PriceLine = {
  tierId: number | string
  name: string
  /** Price of one ticket, in cents. */
  unitPrice: number
  quantity: number
}

export type PromoRule = {
  discountType: 'percent' | 'fixed'
  /** Percent off (0-100) or dollars off the whole order. */
  amount: number
}

export type FeeSettings = {
  /** Booking fee per ticket, in cents. 0 means the Cirque absorbs card fees. */
  bookingFeePerTicket: number
  gstEnabled: boolean
  /** e.g. 5 for 5%. */
  gstRate: number
}

export type OrderTotals = {
  ticketCount: number
  subtotal: number
  discount: number
  bookingFee: number
  gst: number
  total: number
}

/**
 * Works out what a fan pays. Discounts apply to tickets only, the booking fee is per paid
 * ticket, and GST (when on) is charged on the discounted tickets plus the booking fee.
 */
export function computeTotals(
  lines: PriceLine[],
  promo: PromoRule | null,
  fees: FeeSettings,
): OrderTotals {
  const ticketCount = lines.reduce((n, l) => n + l.quantity, 0)
  const subtotal = lines.reduce((n, l) => n + l.unitPrice * l.quantity, 0)

  let discount = 0
  if (promo) {
    discount =
      promo.discountType === 'percent'
        ? Math.round((subtotal * clamp(promo.amount, 0, 100)) / 100)
        : Math.round(Math.max(0, promo.amount) * 100)
    discount = Math.min(discount, subtotal)
  }

  const afterDiscount = subtotal - discount
  // Free orders (all comps, or 100% codes) don't pay a booking fee.
  const bookingFee = afterDiscount > 0 ? fees.bookingFeePerTicket * ticketCount : 0
  const gst = fees.gstEnabled ? Math.round(((afterDiscount + bookingFee) * fees.gstRate) / 100) : 0

  return { ticketCount, subtotal, discount, bookingFee, gst, total: afterDiscount + bookingFee + gst }
}

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n))
}
