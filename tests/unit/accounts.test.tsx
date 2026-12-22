import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { AccountsBody } from '@/components/admin/AccountsBody'
import { accountPeriods, moneyInOut, rangeLabel, rangeQuery } from '@/lib/admin/accounts'
import { summarize, type EntryRow, type MerchRow, type OrderRow } from '@/lib/ticketing/accounting'

const now = new Date('2027-01-10T20:00:00Z')
const titles = { '1': { title: 'Night Circus', date: '2027-01-16T05:00:00Z' } }
const order: OrderRow = { event: 1, status: 'paid', total: 100, gst: 0, processingFee: 3, ticketCount: 4 }
const entries: EntryRow[] = [
  { type: 'expense', amount: 500, gst: 0, event: 1 },
  { type: 'income', amount: 200, gst: 0, event: 1 },
  { type: 'expense', amount: 20, gst: 0, event: null },
]
const reportOf = (orders: OrderRow[], rows: EntryRow[], from: string | null = null, to: string | null = null, merch: MerchRow[] = []) => ({
  ...summarize(orders, rows, titles, merch),
  from,
  to,
})
const show = (report: ReturnType<typeof reportOf>) => render(<AccountsBody report={report} now={now} />)

describe('accountPeriods', () => {
  it('offers this month, last month (over New Year) and this year, and marks the one shown', () => {
    const periods = accountPeriods(now, { from: '2026-12-01', to: '2026-12-31' })
    expect(periods.map((p) => [p.label, p.href, p.current])).toEqual([
      ['All time', '/admin/accounting', false],
      ['This month', '/admin/accounting?from=2027-01-01&to=2027-01-31', false],
      ['Last month', '/admin/accounting?from=2026-12-01&to=2026-12-31', true],
      ['This year', '/admin/accounting?from=2027-01-01&to=2027-12-31', false],
    ])
  })

  it('goes by the Whistler day: late on Dec 31 is still December', () => {
    const [, thisMonth, lastMonth] = accountPeriods(new Date('2027-01-01T04:00:00Z'), { from: null, to: null })
    expect(thisMonth.href).toContain('from=2026-12-01')
    expect(lastMonth.href).toContain('from=2026-11-01&to=2026-11-30')
  })
})

describe('range words and links', () => {
  it('covers open and closed ranges', () => {
    expect(rangeLabel({ from: null, to: null })).toBe('All time')
    expect(rangeLabel({ from: '2027-01-01', to: null })).toMatch(/^Since Jan.* 1, 2027$/)
    expect(rangeLabel({ from: null, to: '2027-01-31' })).toMatch(/^Up to Jan.* 31, 2027$/)
    expect(rangeLabel({ from: '2027-01-01', to: '2027-01-31' })).toMatch(/1, 2027 to .*31, 2027$/)
    expect(rangeQuery({ from: null, to: '2027-01-31' })).toBe('?to=2027-01-31')
  })
})

describe('moneyInOut', () => {
  it.each([
    ['no GST', [order], entries],
    ['GST owing', [{ ...order, gst: 5 }], entries],
    ['GST to claim back', [order], [{ type: 'expense', amount: 105, gst: 5, event: 1 }] as EntryRow[]],
    ['a refund', [order, { ...order, status: 'refunded', refundedAmount: 100 }], entries],
  ])('adds up to the profit with %s', (_, orders, rows) => {
    const report = reportOf(orders, rows)
    const { totalIn, totalOut } = moneyInOut(report)
    expect(totalIn - totalOut).toBe(report.totals.profit)
  })
})

describe('AccountsBody', () => {
  it('leads with the loss and shows where it came from', () => {
    show(reportOf([order], entries))
    expect(within(screen.getByRole('region', { name: 'Loss' })).getByText('-$223.00')).toBeTruthy()
    const moneyIn = screen.getByRole('region', { name: 'Money in' })
    expect(within(moneyIn).getByText('Other income').nextSibling?.textContent).toContain('$200.00')
    expect(within(moneyIn).getByText('Total').nextSibling?.textContent).toContain('$300.00')
    expect(within(screen.getByRole('region', { name: 'Money out' })).getByText('Total').nextSibling?.textContent).toContain('$523.00')
  })

  it('links each event to its overview, with a General row and a total', () => {
    show(reportOf([order], entries))
    expect(screen.getByRole('link', { name: 'Night Circus' }).getAttribute('href')).toBe('/admin/collections/events/1/overview')
    expect(screen.getByRole('row', { name: /General \(no event\)/ }).textContent).toBe('General (no event)0——$20.00——-$20.00')
    expect(screen.getByRole('row', { name: /^Total/ }).textContent).toContain('-$223.00')
  })

  it('shows GST only when there is some', () => {
    const { unmount } = show(reportOf([order], entries))
    expect(screen.queryByText('GST owing')).toBeNull()
    unmount()
    show(reportOf([{ ...order, gst: 5 }], entries))
    expect(screen.getByRole('columnheader', { name: 'GST owing' })).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'Money out' })).getByText('GST owing').nextSibling?.textContent).toContain('$5.00')
  })

  it('shows merch only when some has sold, and still adds up to the profit', () => {
    const { unmount } = show(reportOf([order], entries))
    expect(screen.queryByText('Merch sales')).toBeNull()
    unmount()
    const report = reportOf([order], entries, null, null, [{ status: 'paid', total: 80, gst: 0, processingFee: 2 }])
    show(report)
    expect(within(screen.getByRole('region', { name: 'Money in' })).getByText('Merch sales').nextSibling?.textContent).toContain('$80.00')
    expect(screen.getByRole('row', { name: /^Merch \(online\)/ }).textContent).toContain('$78.00')
    const { totalIn, totalOut } = moneyInOut(report)
    expect(totalIn - totalOut).toBe(report.totals.profit)
  })

  it('keeps the chosen dates in the boxes, the CSV link and the period buttons', () => {
    show(reportOf([], [], '2027-01-01', '2027-01-31'))
    expect((screen.getByLabelText('From') as HTMLInputElement).value).toBe('2027-01-01')
    expect((screen.getByLabelText('To') as HTMLInputElement).value).toBe('2027-01-31')
    expect(screen.getByRole('link', { name: 'Download CSV' }).getAttribute('href')).toBe('/api/accounting/export.csv?from=2027-01-01&to=2027-01-31')
    expect(screen.getByRole('link', { name: 'This month' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByText('Nothing in this period yet.')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })
})
