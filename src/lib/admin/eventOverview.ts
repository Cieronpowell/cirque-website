import type { Payload } from 'payload'

import type { Dj, Event, LedgerEntry, Media, TicketTier } from '@/payload-types'
import { summarize, type EntryRow, type EventSummary, type OrderRow } from '@/lib/ticketing/accounting'
import { isFeatureOn } from '@/lib/featureFlags'
import { guestTotals, type GuestTotals } from '@/lib/ticketing/guestList'
import { breakEven, hasCosts } from '@/lib/plan/money'
import { checkSheet, setsOf } from '@/lib/plan/runSheet'
import { loadForecast, loadRunSheet } from '@/lib/plan/store'
import { tierAvailability, type TierState } from '@/lib/ticketing/availability'

/** Where an event stands, in the words the team uses. */
export type EventStage = 'draft' | 'on-sale' | 'listed' | 'ended'

export const STAGE_LABEL: Record<EventStage, string> = {
  draft: 'Draft: not on the website',
  'on-sale': 'On the website · on sale',
  listed: 'On the website',
  ended: 'Ended',
}

export function eventStage(
  event: Pick<Event, '_status' | 'date' | 'endDate' | 'ticketUrl'>,
  { now, tiersOnSale }: { now: Date; tiersOnSale: boolean },
): EventStage {
  const end = new Date(event.endDate ?? event.date)
  if (end <= now) return 'ended'
  if (event._status !== 'published') return 'draft'
  return tiersOnSale || event.ticketUrl ? 'on-sale' : 'listed'
}

export type TierRow = {
  id: number
  name: string
  price: number
  capacity: number
  sold: number
  state: TierState | 'hidden'
  /** 0–100, for the sales bar. */
  percent: number
}

const TIER_STATE_LABEL: Record<TierRow['state'], string> = {
  'on-sale': 'On sale',
  'sold-out': 'Sold out',
  'not-yet': 'Not on sale yet',
  ended: 'Sales ended',
  locked: 'Opens next',
  hidden: 'Hidden',
}
export const tierStateLabel = (s: TierRow['state']) => TIER_STATE_LABEL[s]

/**
 * One row per tier in selling order, with tickets sold (valid or checked in). Hidden tiers come
 * last. `taken` also counts tickets held at checkout, so states match what fans see.
 */
export function tierRows(
  tiers: TicketTier[],
  sold: Record<string, number>,
  taken: Record<string, number>,
  ctx: { now: Date; eventStart?: string | null },
): TierRow[] {
  const states = new Map(tierAvailability(tiers, taken, ctx).map((t) => [String(t.id), t.state]))
  const ordered = [...tiers].sort(
    (a, b) => Number(a.active === false) - Number(b.active === false) || (a.sortOrder ?? 0) - (b.sortOrder ?? 0),
  )
  return ordered.map((t) => {
    const n = sold[String(t.id)] ?? 0
    return {
      id: t.id,
      name: t.name,
      price: t.price,
      capacity: t.capacity,
      sold: n,
      state: states.get(String(t.id)) ?? 'hidden',
      percent: t.capacity > 0 ? Math.min(100, Math.round((n / t.capacity) * 100)) : 0,
    }
  })
}

/** Sold and capacity over the same tiers, hidden ones left out, so "sold / capacity" adds up. */
export function salesTotals(rows: TierRow[]) {
  const listed = rows.filter((r) => r.state !== 'hidden')
  return { capacity: listed.reduce((n, r) => n + r.capacity, 0), sold: listed.reduce((n, r) => n + r.sold, 0) }
}

export type ChecklistItem = { label: string; done: boolean; tab?: string }

/** What's left to do for an event, in the order it usually happens. */
export function eventChecklist(
  event: Pick<Event, '_status' | 'image' | 'summary' | 'djs' | 'lineup' | 'ticketUrl'>,
  ctx: { tierCount: number; ended: boolean; photoCount: number; expenseCount: number },
): ChecklistItem[] {
  const items: ChecklistItem[] = [
    { label: 'Poster and a one-line summary', done: Boolean(event.image && event.summary), tab: 'Event details' },
    { label: 'Lineup', done: (event.djs?.length ?? 0) + (event.lineup?.length ?? 0) > 0, tab: 'Lineup' },
    { label: 'Tickets on sale or a ticket link', done: ctx.tierCount > 0 || Boolean(event.ticketUrl), tab: 'Tickets' },
    { label: 'On the website', done: event._status === 'published' },
  ]
  if (ctx.ended) {
    items.push({ label: 'Photos in the gallery', done: ctx.photoCount > 0 })
    items.push({ label: 'Costs logged', done: ctx.expenseCount > 0, tab: 'Photos & money' })
  }
  return items
}

export type EventOverview = {
  event: Event
  djs: Dj[]
  image: Media | null
  stage: EventStage
  tiers: TierRow[]
  capacity: number
  sold: number
  checkedIn: number
  /** Null while the guest list feature is off. */
  guests: GuestTotals | null
  money: EventSummary
  entries: LedgerEntry[]
  gallery: { id: number; photoCount: number } | null
  /** Whether the Add photos page is switched on. */
  bulkUpload?: boolean
  checklist: ChecklistItem[]
  /** Missing while the run sheet feature is off. */
  runSheet?: { sets: number; problems: number }
  /** Missing while the money forecast feature is off. `need` is null when a full room wouldn't cover the costs. */
  forecast?: { costed: boolean; need: number | null }
}

/** The Run sheet and Forecast cards, for whichever of those features is on. */
async function planCards(payload: Payload, id: number): Promise<Pick<EventOverview, 'runSheet' | 'forecast'>> {
  const [sheetOn, forecastOn] = await Promise.all([isFeatureOn(payload, 'runSheet'), isFeatureOn(payload, 'moneyForecast')])
  const [sheet, money] = await Promise.all([sheetOn && loadRunSheet(payload, id), forecastOn && loadForecast(payload, id)])
  return {
    ...(sheet && { runSheet: { sets: setsOf(sheet.items).length, problems: sheet.items.length ? checkSheet(sheet.items, { names: sheet.names, ...sheet.night }).length : 0 } }),
    ...(money && { forecast: { costed: hasCosts(money.plan, money.actuals), need: breakEven(money) } }),
  }
}

const count = (rows: Array<{ tier: number | { id: number } }>) =>
  rows.reduce<Record<string, number>>((acc, r) => {
    const id = String(typeof r.tier === 'object' ? r.tier.id : r.tier)
    acc[id] = (acc[id] ?? 0) + 1
    return acc
  }, {})

/** Everything the event Overview tab shows, loaded as an admin. */
export async function loadEventOverview(payload: Payload, id: number | string, now = new Date()): Promise<EventOverview | null> {
  const event = await payload
    .findByID({ collection: 'events', id, depth: 1, draft: true, overrideAccess: true, joins: false })
    .catch(() => null)
  if (!event) return null

  const guestListOn = await isFeatureOn(payload, 'guestList')
  const [tiers, tickets, orders, entries, galleries, guests, bulkUpload, plans] = await Promise.all([
    payload.find({ collection: 'ticket-tiers', where: { event: { equals: event.id } }, pagination: false, depth: 0, overrideAccess: true }),
    payload.find({
      collection: 'tickets',
      where: { and: [{ event: { equals: event.id } }, { status: { in: ['held', 'valid', 'checked-in'] } }] },
      pagination: false,
      depth: 0,
      select: { tier: true, status: true },
      overrideAccess: true,
    }),
    payload.find({
      collection: 'orders',
      where: { and: [{ event: { equals: event.id } }, { status: { in: ['paid', 'comp', 'refunded'] } }] },
      pagination: false,
      depth: 0,
      overrideAccess: true,
    }),
    payload.find({ collection: 'ledger-entries', where: { event: { equals: event.id } }, pagination: false, depth: 0, sort: 'date', overrideAccess: true }),
    payload.find({ collection: 'galleries', where: { event: { equals: event.id } }, limit: 1, depth: 0, overrideAccess: true }),
    guestListOn && payload.find({
      collection: 'guests',
      where: { event: { equals: event.id } },
      pagination: false,
      depth: 0,
      select: { plusOnes: true, arrived: true },
      overrideAccess: true,
    }),
    isFeatureOn(payload, 'bulkPhotoUpload'),
    planCards(payload, event.id),
  ])

  const valid = tickets.docs.filter((t) => t.status === 'valid' || t.status === 'checked-in')
  const rows = tierRows(tiers.docs, count(valid), count(tickets.docs), { now, eventStart: event.date })
  const orderRows: OrderRow[] = orders.docs.map((o) => ({
    ...o,
    event: event.id,
    ticketCount: (o.items ?? []).reduce((n, i) => n + (i.quantity ?? 0), 0),
  }))
  const entryRows: EntryRow[] = entries.docs.map((e) => ({ ...e, event: event.id }))
  const { totals } = summarize(orderRows, entryRows, { [String(event.id)]: { title: event.title, date: event.date } })

  const ended = new Date(event.endDate ?? event.date) <= now
  const g = galleries.docs[0]
  const gallery = g ? { id: g.id, photoCount: g.photos?.length ?? 0 } : null
  const djs = (event.djs ?? []).filter((d): d is Dj => typeof d === 'object' && d !== null)

  return {
    event,
    djs,
    image: typeof event.image === 'object' ? (event.image ?? null) : null,
    stage: eventStage(event, { now, tiersOnSale: rows.some((r) => r.state === 'on-sale') }),
    tiers: rows,
    ...salesTotals(rows),
    checkedIn: tickets.docs.filter((t) => t.status === 'checked-in').length,
    guests: guests ? guestTotals(guests.docs) : null,
    money: totals,
    entries: entries.docs,
    gallery,
    bulkUpload,
    ...plans,
    checklist: eventChecklist(event, {
      tierCount: tiers.docs.length,
      ended,
      photoCount: gallery?.photoCount ?? 0,
      expenseCount: entries.docs.filter((e) => e.type === 'expense').length,
    }),
  }
}
