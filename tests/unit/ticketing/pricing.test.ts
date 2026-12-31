import { describe, expect, it } from 'vitest'

import { formatCents, toCents } from '@/lib/ticketing/money'
import { computeTotals, type PriceLine } from '@/lib/ticketing/pricing'

const noFees = { bookingFeePerTicket: 0, gstEnabled: false, gstRate: 5 }
const lines: PriceLine[] = [
  { tierId: 1, name: 'Early bird', unitPrice: 2500, quantity: 2 },
  { tierId: 2, name: 'Tier 1', unitPrice: 3000, quantity: 1 },
]

describe('money', () => {
  it('converts dollars to cents without float drift', () => {
    expect(toCents(19.99)).toBe(1999)
    expect(toCents(0.1 + 0.2)).toBe(30)
    expect(toCents(null)).toBe(0)
    expect(toCents(Number.NaN)).toBe(0)
  })
  it('formats cents as CAD', () => {
    expect(formatCents(8000)).toBe('$80.00')
    expect(formatCents(null)).toBe('$0.00')
  })
})

describe('computeTotals', () => {
  it('takes a percent off only as many tickets as the code covers, dearest first', () => {
    const mixed: PriceLine[] = [
      { tierId: 1, name: 'Early bird', unitPrice: 2000, quantity: 3 },
      { tierId: 2, name: 'VIP', unitPrice: 5000, quantity: 2 },
    ]
    const off = (maxTickets?: number | null) => computeTotals(mixed, { discountType: 'percent', amount: 50, maxTickets }, noFees).discount
    expect(off(1)).toBe(2500)
    expect(off(3)).toBe(6000)
    expect(off(99)).toBe(8000)
    for (const all of [undefined, null, 0]) expect(off(all)).toBe(8000)
  })

  it('adds up tickets with no fees or codes', () => {
    expect(computeTotals(lines, null, noFees)).toEqual({
      ticketCount: 3,
      subtotal: 8000,
      discount: 0,
      bookingFee: 0,
      gst: 0,
      total: 8000,
    })
  })

  it('applies a percent code to tickets only, then the booking fee per ticket', () => {
    const t = computeTotals(lines, { discountType: 'percent', amount: 10 }, { ...noFees, bookingFeePerTicket: 100 })
    expect(t.discount).toBe(800)
    expect(t.bookingFee).toBe(300)
    expect(t.total).toBe(8000 - 800 + 300)
  })

  it('applies a fixed dollar code and never discounts below zero', () => {
    expect(computeTotals(lines, { discountType: 'fixed', amount: 15 }, noFees).discount).toBe(1500)
    const huge = computeTotals(lines, { discountType: 'fixed', amount: 500 }, { ...noFees, bookingFeePerTicket: 100 })
    expect(huge.discount).toBe(8000)
    expect(huge.total).toBe(0)
  })

  it('skips the booking fee on a free order', () => {
    const t = computeTotals(lines, { discountType: 'percent', amount: 100 }, { ...noFees, bookingFeePerTicket: 150 })
    expect(t.bookingFee).toBe(0)
    expect(t.total).toBe(0)
  })

  it('clamps silly percentages', () => {
    expect(computeTotals(lines, { discountType: 'percent', amount: 150 }, noFees).discount).toBe(8000)
    expect(computeTotals(lines, { discountType: 'percent', amount: -5 }, noFees).discount).toBe(0)
  })

  it('charges GST on discounted tickets plus the booking fee when turned on', () => {
    const t = computeTotals(
      lines,
      { discountType: 'fixed', amount: 10 },
      { bookingFeePerTicket: 100, gstEnabled: true, gstRate: 5 },
    )
    // (8000 - 1000 + 300) * 5% = 365
    expect(t.gst).toBe(365)
    expect(t.total).toBe(7000 + 300 + 365)
  })
})
