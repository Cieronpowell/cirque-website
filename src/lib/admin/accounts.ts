import { dayIn, type AccountingReport, type EventSummary } from '../ticketing/accounting'
import { monthRange } from './home'

type Range = { from: string | null; to: string | null }

export type Period = { label: string; href: string; current: boolean }

export const ACCOUNTS_PATH = '/admin/accounting'

export function rangeQuery({ from, to }: Range) {
  const qs = new URLSearchParams({ ...(from ? { from } : {}), ...(to ? { to } : {}) }).toString()
  return qs ? `?${qs}` : ''
}

/** One-tap periods for the accounts page, in Whistler days. */
export function accountPeriods(now: Date, shown: Range): Period[] {
  const month = monthRange(now)
  const lastMonth = monthRange(new Date(month.start.getTime() - 86_400_000))
  const year = dayIn(now).slice(0, 4)
  const periods: Array<[string, Range]> = [
    ['All time', { from: null, to: null }],
    ['This month', { from: month.from, to: month.to }],
    ['Last month', { from: lastMonth.from, to: lastMonth.to }],
    ['This year', { from: `${year}-01-01`, to: `${year}-12-31` }],
  ]
  return periods.map(([label, range]) => ({
    label,
    href: `${ACCOUNTS_PATH}${rangeQuery(range)}`,
    current: range.from === shown.from && range.to === shown.to,
  }))
}

/** An ISO day in words, e.g. "Jan 15, 2027". */
export function dayLabel(day: string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric' }).format(
    new Date(`${day}T12:00:00Z`),
  )
}

export function rangeLabel({ from, to }: Range) {
  if (from && to) return from === to ? dayLabel(from) : `${dayLabel(from)} to ${dayLabel(to)}`
  if (from) return `Since ${dayLabel(from)}`
  if (to) return `Up to ${dayLabel(to)}`
  return 'All time'
}

export type MoneyLine = { label: string; cents: number }

/** The totals as money in and money out, so that in minus out is always the profit. */
export function moneyInOut({ totals: t, gstOwing }: Pick<AccountingReport, 'totals' | 'gstOwing'>) {
  const moneyIn: MoneyLine[] = [
    { label: 'Ticket sales', cents: t.ticketSales },
    ...(t.merchSales > 0 ? [{ label: 'Merch sales', cents: t.merchSales }] : []),
    { label: 'Other income', cents: t.otherIncome },
    ...(gstOwing < 0 ? [{ label: 'GST to claim back', cents: -gstOwing }] : []),
  ]
  const moneyOut: MoneyLine[] = [
    { label: 'Expenses', cents: t.expenses },
    { label: 'Square fees', cents: t.squareFees },
    { label: 'Refunds', cents: t.refunds },
    ...(gstOwing > 0 ? [{ label: 'GST owing', cents: gstOwing }] : []),
  ]
  const sum = (lines: MoneyLine[]) => lines.reduce((n, l) => n + l.cents, 0)
  return { moneyIn, moneyOut, totalIn: sum(moneyIn), totalOut: sum(moneyOut) }
}

/** What an event still owes in GST (negative when more was paid than collected). */
export const gstOf = (r: Pick<EventSummary, 'gstCollected' | 'gstPaid'>) => r.gstCollected - r.gstPaid
