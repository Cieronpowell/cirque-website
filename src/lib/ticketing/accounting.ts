import type { Payload, Where } from 'payload'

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
}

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
  discounts: number
  bookingFees: number
  refunds: number
  gstCollected: number
  squareFees: number
  otherIncome: number
  expenses: number
  gstPaid: number
  /** Ticket sales and other income after refunds, Square fees and expenses, with GST taken out. */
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

/** Rolls orders and ledger entries up into one row per event plus a "General" row. */
export function summarize(orders: OrderRow[], entries: EntryRow[], titles: Record<string, { title: string; date: string | null }>) {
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
    r.orders += 1
    if (o.status !== 'refunded') r.ticketsSold += o.ticketCount
    r.ticketSales += toCents(o.total)
    r.discounts += toCents(o.discount)
    r.bookingFees += toCents(o.bookingFee)
    r.refunds += toCents(o.refundedAmount)
    // A full refund returns the GST too.
    if (o.status !== 'refunded') r.gstCollected += toCents(o.gst)
    r.squareFees += toCents(o.processingFee)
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
    r.profit = r.ticketSales - r.refunds + r.otherIncome - r.gstCollected - r.squareFees - (r.expenses - r.gstPaid)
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

const isoDay = (v: string | null | undefined) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null)

/** Loads paid orders (by payment date) and ledger entries (by entry date) in the range. */
export async function accountingReport(payload: Payload, range: { from?: string | null; to?: string | null }): Promise<AccountingReport> {
  const from = isoDay(range.from)
  const to = isoDay(range.to)
  const between = (field: string): Where[] => [
    ...(from ? [{ [field]: { greater_than_equal: `${from}T00:00:00.000Z` } }] : []),
    ...(to ? [{ [field]: { less_than_equal: `${to}T23:59:59.999Z` } }] : []),
  ]

  const orders = await payload.find({
    collection: 'orders',
    where: { and: [{ status: { in: ['paid', 'comp', 'refunded'] } }, ...between('paidAt')] },
    limit: 0,
    pagination: false,
    depth: 1,
    overrideAccess: true,
  })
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

  const orderRows: OrderRow[] = orders.docs.map((o) => ({
    ...o,
    event: o.event as OrderRow['event'],
    ticketCount: (o.items ?? []).reduce((n, i) => n + (i.quantity ?? 0), 0),
  }))
  const entryRows: EntryRow[] = entries.docs.map((e) => ({ ...e, event: e.event as EntryRow['event'] }))
  return { ...summarize(orderRows, entryRows, titles), from, to }
}

const CSV_COLUMNS: Array<[keyof EventSummary, string]> = [
  ['title', 'Event'],
  ['date', 'Date'],
  ['orders', 'Orders'],
  ['ticketsSold', 'Tickets sold'],
  ['ticketSales', 'Ticket sales'],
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
const MONEY = new Set<keyof EventSummary>(['ticketSales', 'discounts', 'bookingFees', 'refunds', 'squareFees', 'otherIncome', 'expenses', 'gstCollected', 'gstPaid', 'profit'])

export const ACCOUNTING_COLUMNS = CSV_COLUMNS
export const isMoneyColumn = (k: keyof EventSummary) => MONEY.has(k)

function cell(v: unknown): string {
  const s = v == null ? '' : String(v)
  // Quote, and stop spreadsheet formula injection from text such as event titles.
  const safe = typeof v === 'string' && /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s
  return /[",\n]/.test(safe) || safe !== s ? `"${safe.replace(/"/g, '""')}"` : safe
}

export function accountingCsv(report: Pick<AccountingReport, 'rows' | 'totals'>): string {
  const fmt = (r: EventSummary, k: keyof EventSummary) =>
    MONEY.has(k) ? ((r[k] as number) / 100).toFixed(2) : k === 'date' ? (r.date ?? '').slice(0, 10) : r[k]
  const lines = [CSV_COLUMNS.map(([, label]) => label).join(',')]
  for (const r of [...report.rows, report.totals]) lines.push(CSV_COLUMNS.map(([k]) => cell(fmt(r, k))).join(','))
  return lines.join('\n') + '\n'
}

export const money = formatCents
