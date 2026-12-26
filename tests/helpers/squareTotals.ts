import type { CheckoutInput } from '../../src/lib/ticketing/square'

/**
 * What Square would charge for an order, worked out from what we sent it. Pretend Square clients
 * answer with this, so a test fails if the site and Square would disagree about the price.
 */
export function squareTotals(input: Pick<CheckoutInput, 'lines' | 'discount' | 'bookingFee' | 'gstRate'>) {
  const lines = input.lines.reduce((n, l) => n + l.unitPrice * l.quantity, 0)
  const fee = input.bookingFee ? input.bookingFee.perTicket * input.bookingFee.tickets : 0
  const beforeTax = lines - (input.discount?.amount ?? 0) + fee
  const tax = Math.round((beforeTax * (input.gstRate ?? 0)) / 100)
  return { total: beforeTax + tax, tax }
}
