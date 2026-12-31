import type { Payload, Where } from 'payload'

import { csvCell } from '../csv'
import { formatCents, toCents } from './money'

export type OrderRow = {
  event: number | string | { id: number | string; title?: string; date?: string } | null
  status: string
  total?: number | null
  discount?: number | null
  bookingFee?: number | null
  gst?: number | null
  processingFee?: number | null
  refundedAmount?: number | null
  ticketCount: number
  /** Tickets of this order that were passed on. Whoever bought them has an order that counts them. */
  passedOn?: { tickets: number; gst: number }
  /** False when only the refund falls in the report period. */
  countSale?: boolean
  /** False when only the sale falls in the report period. */
  countRefund?: boolean
}

/** A merch order bought on the site. */
export type MerchRow = Pick<OrderRow, 'status' | 'total' | 'gst' | 'processingFee' | 'refundedAmount' | 'countSale' | 'countRefund'>

export type EntryRow = {
  type: 'income' | 'expense'
  amount: number
  gst?: number | null
  event?: number | string | { id: number | string; title?: string; date?: string } | null
}

export type EventSummary = {
  eventId: string | null
  title: string
  date: string | null
  orders: number
  ticketsSold: number
  /** All amounts in cents. */
  ticketSales: number
  /** Merch sold on the site, with shipping. */
  merchSales: number
  discounts: number
  bookingFees: number
  refunds: number
  gstCollected: number
  squareFees: number
  otherIncome: number
  expenses: number
  gstPaid: number
  /** Ticket sales, merch and other income after refunds, Square fees and expenses, with GST taken out. */
  profit: number
}

const keyOf = (e: EntryRow['event']) => (e == null ? null : String(typeof e === 'object' ? e.id : e))

function blank(eventId: string | null, title: string, date: string | null): EventSummary {
  return {
    eventId,
    title,
    date,
    orders: 0,
    ticketsSold: 0,
    ticketSales: 0,
    merchSales: 0,
    discounts: 0,
    bookingFees: 0,
    refunds: 0,
    gstCollected: 0,
    squareFees: 0,
    otherIncome: 0,
    expenses: 0,
    gstPaid: 0,
    profit: 0,
  }
}

/** Rolls orders and ledger entries up into one row per event, plus "Merch (online)" and "General" rows. */
export function summarize(
  orders: OrderRow[],
  entries: EntryRow[],
  titles: Record<string, { title: string; date: string | null }>,
  merch: MerchRow[] = [],
) {
  const rows = new Map<string | null, EventSummary>()
  const row = (id: string | null) => {
    if (!rows.has(id)) {
      const t = id ? titles[id] : null
      rows.set(id, blank(id, id ? (t?.title ?? `Event ${id}`) : 'General (no event)', t?.date ?? null))
    }
    return rows.get(id)!
  }

  for (const o of orders) {
    if (!['paid', 'comp', 'refunded'].includes(o.status)) continue
    const r = row(keyOf(o.event))
    if (o.countSale !== false) {
      r.orders += 1
      if (o.status !== 'refunded') r.ticketsSold += o.ticketCount - (o.passedOn?.tickets ?? 0)
      r.ticketSales += toCents(o.total)
      r.discounts += toCents(o.discount)
      r.bookingFees += toCents(o.bookingFee)
      r.gstCollected += toCents(o.gst)
      r.squareFees += toCents(o.processingFee)
    }
    if (o.countRefund !== false && toCents(o.refundedAmount) > 0) {
      r.refunds += toCents(o.refundedAmount)
      // A full refund hands the GST back too.
      if (o.status === 'refunded') r.gstCollected -= toCents(o.gst)
      else r.gstCollected -= toCents(o.passedOn?.gst)
    }
  }
  const merchSold = merch.filter((o) => o.status === 'paid' || o.status === 'refunded')
  if (merchSold.length) {
    const r = blank(null, 'Merch (online)', null)
    rows.set('merch', r)
    for (const o of merchSold) {
      if (o.countSale !== false) {
        r.orders += 1
        r.merchSales += toCents(o.total)
        r.gstCollected += toCents(o.gst)
        r.squareFees += toCents(o.processingFee)
      }
      if (o.countRefund !== false && toCents(o.refundedAmount) > 0) {
        r.refunds += toCents(o.refundedAmount)
        if (o.status === 'refunded') r.gstCollected -= toCents(o.gst)
      }
    }
  }
  for (const e of entries) {
    const r = row(keyOf(e.event))
    if (e.type === 'income') {
      r.otherIncome += toCents(e.amount)
      r.gstCollected += toCents(e.gst)
    } else {
      r.expenses += toCents(e.amount)
      r.gstPaid += toCents(e.gst)
    }
  }
  for (const r of rows.values()) {
    r.profit = r.ticketSales + r.merchSales - r.refunds + r.otherIncome - r.gstCollected - r.squareFees - (r.expenses - r.gstPaid)
  }

  const list = [...rows.values()].sort((a, b) => {
    if (!a.eventId) return 1
    if (!b.eventId) return -1
    return (b.date ?? '').localeCompare(a.date ?? '')
  })
  const totals = list.reduce((t, r) => {
    for (const k of Object.keys(t) as Array<keyof EventSummary>) {
      if (typeof t[k] === 'number') (t[k] as number) += r[k] as number
    }
    return t
  }, blank(null, 'Total', null))
  return { rows: list, totals, gstOwing: totals.gstCollected - totals.gstPaid }
}

export type AccountingReport = ReturnType<typeof summarize> & { from: string | null; to: string | null }

/** A real calendar day (2000 to 2099) from the address bar, or null, so bad input can't break the report. */
export function isoDay(v: string | null | undefined) {
  if (!v || !/^20\d{2}-\d{2}-\d{2}$/.test(v)) return null
  const at = new Date(`${v}T12:00:00Z`)
  return !Number.isNaN(at.getTime()) && at.toISOString().startsWith(v) ? v : null
}

const TZ = 'America/Vancouver'

/** The calendar day of an instant in Whistler, as YYYY-MM-DD. */
export function dayIn(at: Date, timeZone = TZ) {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at)
}

/** How far a time zone's wall clock is ahead of UTC at an instant, in ms (negative for BC). */
function tzOffset(at: number, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(new Date(at))
      .map((p) => [p.type, p.value]),
  )
  const wall = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second)
  return wall - Math.floor(at / 1000) * 1000
}

/** The instant a calendar day starts in Whistler, e.g. 2027-01-01 -> 2027-01-01T08:00:00Z. */
export function startOfDayIn(day: string, timeZone = TZ): Date {
  const [y, m, d] = day.split('-').map(Number)
  const guess = Date.UTC(y, m - 1, d)
  let at = guess - tzOffset(guess, timeZone)
  at = guess - tzOffset(at, timeZone) // second pass settles daylight-saving changes
  return new Date(at)
}

/** The day after an ISO day, as an ISO day. */
const nextDay = (day: string) => new Date(Date.parse(`${day}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10)

/** Report bounds in UTC for whole Whistler days: [from 00:00, day after `to` 00:00). */
export function reportBounds(from: string | null, to: string | null) {
  return {
    start: from ? startOfDayIn(from) : null,
    end: to ? startOfDayIn(nextDay(to)) : null,
  }
}

/**
 * Loads orders paid or refunded in the range (each counted in its own period) and ledger entries
 * by entry date. Days are Whistler days, so an 8pm sale on Dec 31 stays in December.
 */
export async function accountingReport(payload: Payload, range: { from?: string | null; to?: string | null }): Promise<AccountingReport> {
  const from = isoDay(range.from)
  const to = isoDay(range.to)
  const { start, end } = reportBounds(from, to)
  const between = (field: string): Where[] => [
    ...(start ? [{ [field]: { greater_than_equal: start.toISOString() } }] : []),
    ...(end ? [{ [field]: { less_than: end.toISOString() } }] : []),
  ]
  const inRange = (iso: string | null | undefined) =>
    Boolean(iso) && (!start || new Date(iso!) >= start) && (!end || new Date(iso!) < end)

  const soldOrRefunded: Where = { or: [{ and: between('paidAt') }, { and: between('refundedAt') }] }
  const orders = await payload.find({
    collection: 'orders',
    where: {
      and: [
        { status: { in: ['paid', 'comp', 'refunded'] } },
        soldOrRefunded,
      ],
    },
    pagination: false,
    depth: 1,
    overrideAccess: true,
  })
  const merch = await payload.find({
    collection: 'merch-orders',
    where: { and: [{ status: { in: ['paid', 'refunded'] } }, soldOrRefunded] },
    pagination: false,
    depth: 0,
    overrideAccess: true,
    select: { status: true, total: true, gst: true, processingFee: true, refundedAmount: true, paidAt: true, refundedAt: true },
  })
  const offers = await payload.find({
    collection: 'ticket-offers',
    where: { and: [{ status: { equals: 'sold' } }, { movedAt: { exists: true } }] },
    pagination: false,
    depth: 0,
    overrideAccess: true,
    select: { sellerOrder: true, paybackGst: true },
  })
  const passedOn = new Map<number, { tickets: number; gst: number }>()
  for (const o of offers.docs) {
    const id = Number(o.sellerOrder)
    const sum = passedOn.get(id) ?? { tickets: 0, gst: 0 }
    passedOn.set(id, { tickets: sum.tickets + 1, gst: sum.gst + (o.paybackGst ?? 0) })
  }
  const entries = await payload.find({
    collection: 'ledger-entries',
    where: { and: between('date') },
    pagination: false,
    depth: 1,
    overrideAccess: true,
  })

  const titles: Record<string, { title: string; date: string | null }> = {}
  const remember = (e: unknown) => {
    if (e && typeof e === 'object' && 'id' in e) {
      const ev = e as { id: number | string; title?: string; date?: string }
      titles[String(ev.id)] = { title: ev.title ?? `Event ${ev.id}`, date: ev.date ?? null }
    }
  }
  orders.docs.forEach((o) => remember(o.event))
  entries.docs.forEach((e) => remember(e.event))

  const counts = (o: { paidAt?: string | null; refundedAt?: string | null }) => ({
    countSale: inRange(o.paidAt),
    // Older refunds without a date count with the sale.
    countRefund: o.refundedAt ? inRange(o.refundedAt) : inRange(o.paidAt),
  })
  const orderRows: OrderRow[] = orders.docs.map((o) => ({
    ...o,
    event: o.event as OrderRow['event'],
    passedOn: passedOn.get(o.id),
    ticketCount: (o.items ?? []).reduce((n, i) => n + (i.quantity ?? 0), 0),
    ...counts(o),
  }))
  const merchRows: MerchRow[] = merch.docs.map((o) => ({ ...o, ...counts(o) }))
  const entryRows: EntryRow[] = entries.docs.map((e) => ({ ...e, event: e.event as EntryRow['event'] }))
  return { ...summarize(orderRows, entryRows, titles, merchRows), from, to }
}

const CSV_COLUMNS: Array<[keyof EventSummary, string]> = [
  ['title', 'Event'],
  ['date', 'Date'],
  ['orders', 'Orders'],
  ['ticketsSold', 'Tickets sold'],
  ['ticketSales', 'Ticket sales'],
  ['merchSales', 'Merch sales'],
  ['discounts', 'Discounts given'],
  ['bookingFees', 'Booking fees'],
  ['refunds', 'Refunds'],
  ['squareFees', 'Square fees'],
  ['otherIncome', 'Other income'],
  ['expenses', 'Expenses'],
  ['gstCollected', 'GST collected'],
  ['gstPaid', 'GST paid'],
  ['profit', 'Profit (ex GST)'],
]
const MONEY = new Set<keyof EventSummary>(['ticketSales', 'merchSales', 'discounts', 'bookingFees', 'refunds', 'squareFees', 'otherIncome', 'expenses', 'gstCollected', 'gstPaid', 'profit'])

/** The report's columns. Merch sales only shows once there are some, so it stays out of the way with the shop off. */
export const accountingColumns = (report: Pick<AccountingReport, 'totals'>) =>
  CSV_COLUMNS.filter(([k]) => k !== 'merchSales' || report.totals.merchSales > 0)

/** The event's date as a Whistler day: a 10pm show is already the next day in UTC. */
export const eventDay = (r: Pick<EventSummary, 'date'>) => (r.date ? dayIn(new Date(r.date)) : '')

export function accountingCsv(report: Pick<AccountingReport, 'rows' | 'totals'>): string {
  const fmt = (r: EventSummary, k: keyof EventSummary) =>
    MONEY.has(k) ? ((r[k] as number) / 100).toFixed(2) : k === 'date' ? eventDay(r) : r[k]
  const columns = accountingColumns(report)
  const lines = [columns.map(([, label]) => label).join(',')]
  for (const r of [...report.rows, report.totals]) lines.push(columns.map(([k]) => csvCell(fmt(r, k))).join(','))
  return lines.join('\n') + '\n'
}

export const money = formatCents
