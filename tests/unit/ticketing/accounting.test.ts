import { describe, expect, it } from 'vitest'

import { accountingCsv, reportBounds, startOfDayIn, summarize, type EntryRow, type OrderRow } from '@/lib/ticketing/accounting'

const titles = {
  '1': { title: 'Night Circus', date: '2027-01-16T05:00:00Z' },
  '2': { title: '=Big Top', date: '2027-02-20T05:00:00Z' },
}

const orders: OrderRow[] = [
  { event: 1, status: 'paid', total: 52, discount: 0, bookingFee: 2, gst: 0, processingFee: 1.76, ticketCount: 2 },
  { event: { id: 1, title: 'Night Circus' }, status: 'paid', total: 31.5, discount: 3, bookingFee: 1, gst: 1.5, processingFee: 1.18, ticketCount: 1 },
  { event: 1, status: 'refunded', total: 26, gst: 0, processingFee: 1.05, refundedAmount: 26, ticketCount: 1 },
  { event: 1, status: 'pending', total: 999, ticketCount: 5 },
  { event: 1, status: 'expired', total: 999, ticketCount: 5 },
  { event: 2, status: 'comp', total: 0, ticketCount: 2 },
]
const entries: EntryRow[] = [
  { type: 'expense', amount: 500, gst: 0, event: 1 },
  { type: 'expense', amount: 105, gst: 5, event: 1 },
  { type: 'income', amount: 400, gst: 0, event: 1 },
  { type: 'expense', amount: 21, gst: 1, event: null },
]

describe('summarize', () => {
  const report = summarize(orders, entries, titles)
  const night = report.rows.find((r) => r.eventId === '1')!

  it('counts only paid, comp and refunded orders', () => {
    expect(night.orders).toBe(3)
    expect(night.ticketsSold).toBe(3)
    expect(night.ticketSales).toBe(10950)
    expect(night.refunds).toBe(2600)
    expect(night.squareFees).toBe(399)
    expect(night.discounts).toBe(300)
    expect(night.bookingFees).toBe(300)
  })

  it('tracks GST collected and paid separately from profit', () => {
    expect(night.gstCollected).toBe(150)
    expect(night.gstPaid).toBe(500)
    // 109.50 - 26 + 400 - 1.50 GST - 3.99 fees - (605 - 5) = -121.99
    expect(night.profit).toBe(-12199)
    expect(report.gstOwing).toBe(150 - 600)
  })

  it('lists events newest first, then a General row, and totals everything', () => {
    expect(report.rows.map((r) => r.title)).toEqual(['=Big Top', 'Night Circus', 'General (no event)'])
    expect(report.totals.expenses).toBe(62600)
    expect(report.totals.ticketsSold).toBe(5)
    expect(report.totals.profit).toBe(report.rows.reduce((n, r) => n + r.profit, 0))
  })
})

describe('passed-on tickets', () => {
  it('count once, for whoever has them now, and take their GST back out', () => {
    const { rows } = summarize(
      [
        // Bought two and passed one on, for $21 with $1 GST in it.
        { event: 1, status: 'paid', total: 42, gst: 2, refundedAmount: 21, ticketCount: 2, passedOn: { tickets: 1, gst: 1 } },
        { event: 1, status: 'paid', total: 21, gst: 1, ticketCount: 1 },
      ],
      [],
      titles,
    )
    expect(rows[0]).toMatchObject({ ticketsSold: 2, ticketSales: 6300, refunds: 2100, gstCollected: 200, profit: 4000 })
  })

  it("don't take the GST out twice when the whole order was refunded", () => {
    const { rows } = summarize([{ event: 1, status: 'refunded', total: 21, gst: 1, refundedAmount: 21, ticketCount: 1, passedOn: { tickets: 1, gst: 1 } }], [], titles)
    expect(rows[0]).toMatchObject({ ticketsSold: 0, gstCollected: 0, profit: 0 })
  })
})

describe('accountingCsv', () => {
  it('writes dollars, ISO dates and a total row, and defuses formula-looking titles', () => {
    const csv = accountingCsv(summarize(orders, entries, titles))
    const lines = csv.trim().split('\n')
    expect(lines[0]).toMatch(/^Event,Date,Orders,Tickets sold,Ticket sales/)
    expect(lines[1]).toMatch(/^"'=Big Top",2027-02-19,1,2,0\.00/)
    expect(lines[2]).toMatch(/^Night Circus,2027-01-15,3,3,109\.50,3\.00,3\.00,26\.00,3\.99,400\.00,605\.00,1\.50,5\.00,-121\.99$/)
    expect(lines.at(-1)).toMatch(/^Total,/)
  })
})

describe('Whistler report days', () => {
  it('starts a day at midnight Whistler time', () => {
    // Pacific Standard Time (UTC-8) in 2026 winter.
    expect(startOfDayIn('2026-01-15').toISOString()).toBe('2026-01-15T08:00:00.000Z')
    // Pacific Daylight Time (UTC-7) in summer.
    expect(startOfDayIn('2026-07-01').toISOString()).toBe('2026-07-01T07:00:00.000Z')
  })

  it('keeps an evening sale on Dec 31 in December', () => {
    const { start, end } = reportBounds('2026-12-01', '2026-12-31')
    const eveningSale = new Date('2027-01-01T04:00:00Z') // 8pm or 9pm Dec 31 in Whistler
    expect(eveningSale >= start! && eveningSale < end!).toBe(true)
    expect(new Date('2027-01-01T09:00:00Z') < end!).toBe(false)
  })

  it('counts a refund in its own period, not the sale period', () => {
    const o: OrderRow = { event: 1, status: 'refunded', total: 30, gst: 0, refundedAmount: 30, ticketCount: 1 }
    const saleOnly = summarize([{ ...o, countSale: true, countRefund: false }], [], {})
    expect(saleOnly.rows[0]).toMatchObject({ ticketSales: 3000, refunds: 0 })
    const refundOnly = summarize([{ ...o, countSale: false, countRefund: true }], [], {})
    expect(refundOnly.rows[0]).toMatchObject({ ticketSales: 0, refunds: 3000, orders: 0 })
  })
})

describe('online merch', () => {
  const merch = [
    { status: 'paid', total: 84, gst: 4, processingFee: 2.65 },
    { status: 'refunded', total: 40, gst: 0, processingFee: 1.42, refundedAmount: 40 },
    { status: 'pending', total: 999 },
  ]

  it('gets a row of its own and counts towards profit', () => {
    const report = summarize([], [], {}, merch)
    expect(report.rows).toHaveLength(1)
    expect(report.rows[0]).toMatchObject({ title: 'Merch (online)', orders: 2, merchSales: 12400, ticketSales: 0, refunds: 4000, gstCollected: 400, squareFees: 407 })
    expect(report.totals.profit).toBe(12400 - 4000 - 400 - 407)
    expect(accountingCsv(report).split('\n')[0]).toContain('Merch sales')
  })

  it('has no row when nothing was sold', () => {
    expect(summarize([], [], {}, [{ status: 'expired', total: 10 }]).rows).toHaveLength(0)
    expect(accountingCsv(summarize(orders, entries, titles))).not.toContain('Merch')
  })
})
