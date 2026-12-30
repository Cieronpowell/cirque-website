import type { Payload } from 'payload'

import type { Event, MoneyPlan as MoneyPlanDoc, RunSheet as RunSheetDoc } from '@/payload-types'
import { isFeatureOn } from '@/lib/featureFlags'
import { hasEnded } from '@/lib/eventQueries'
import { lineupNames, type HomeEvent } from '@/lib/admin/home'
import { summarize, type EntryRow, type OrderRow } from '@/lib/ticketing/accounting'
import { setColumnsIf } from '@/lib/ticketing/cas'
import { toCents } from '@/lib/ticketing/money'
import { getTicketingSettings } from '@/lib/ticketing/service'
import { locationOf, venueOf } from '@/lib/venues'
import { startingPlan, type Actuals, type CostCategory, type MoneyPlan, type SellableTier } from './money'
import { crewSheet, startClock, type RunItem } from './runSheet'

/** The two plans an event can have, and the column each keeps its plan in. */
const COLUMN = { 'run-sheets': 'items', 'money-plans': 'plan' } as const
export type PlanCollection = keyof typeof COLUMN

export type Saved<T> = { value: T; rev: number }
export type SaveResult<T> = { ok: true; rev: number } | { ok: false; status: 404 } | ({ ok: false; status: 409 } & Saved<T>)

async function findPlan<C extends PlanCollection>(payload: Payload, collection: C, eventId: number | string): Promise<{ 'run-sheets': RunSheetDoc; 'money-plans': MoneyPlanDoc }[C] | null> {
  const { docs } = await payload.find({ collection, where: { event: { equals: eventId } }, limit: 1, depth: 0, overrideAccess: true })
  return (docs[0] as never) ?? null
}

/** An event's saved plan, or null before the first save. */
export async function loadPlan<T>(payload: Payload, collection: PlanCollection, eventId: number | string): Promise<Saved<T> | null> {
  const doc = await findPlan(payload, collection, eventId)
  return doc && { value: (doc as unknown as Record<string, T>)[COLUMN[collection]], rev: doc.rev }
}

/**
 * Saves a plan only if nobody has saved since `rev` was read (0 = there was none yet). Otherwise it
 * changes nothing and hands back what's there now.
 */
export async function savePlan<T>(payload: Payload, collection: PlanCollection, eventId: number, value: T, rev: number): Promise<SaveResult<T>> {
  const clash = async (): Promise<SaveResult<T>> => {
    const now = await loadPlan<T>(payload, collection, eventId)
    return now ? { ok: false, status: 409, ...now } : { ok: false, status: 404 }
  }
  const doc = await findPlan(payload, collection, eventId)
  if (doc) {
    const wrote = doc.rev === rev && (await setColumnsIf(payload, collection, doc.id, { rev }, { [COLUMN[collection]]: value, rev: rev + 1 }))
    return wrote ? { ok: true, rev: rev + 1 } : clash()
  }
  const { totalDocs } = await payload.count({ collection: 'events', where: { id: { equals: eventId } }, overrideAccess: true })
  if (!totalDocs || rev !== 0) return { ok: false, status: 404 }
  try {
    await payload.create({ collection, data: { event: eventId, [COLUMN[collection]]: value, rev: 1 } as never, overrideAccess: true })
    return { ok: true, rev: 1 }
  } catch (err) {
    // Someone else made the first save a moment earlier: an event can only have one.
    const now = await clash()
    if (now.ok || now.status === 409) return now
    throw err
  }
}

/** 128 random bits: the link is the only thing keeping the sheet private. */
const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')

/** Makes a crew link, replacing any old one, or takes it away. Returns its key, or null when there's no run sheet. */
export async function setCrewLink(payload: Payload, eventId: number, on: boolean): Promise<{ key: string | null } | null> {
  const doc = await findPlan(payload, 'run-sheets', eventId)
  if (!doc) return null
  const key = on ? newKey() : null
  // Not payload.update, which would write back the items it read and could undo a save made meanwhile.
  await setColumnsIf(payload, 'run-sheets', doc.id, {}, { shareKey: key })
  return { key }
}

/** Minutes from an event's start to its end, or null when no end is set. */
export const endOffset = (e: Pick<Event, 'date' | 'endDate'>) => (e.endDate ? Math.round((Date.parse(e.endDate) - Date.parse(e.date)) / 60_000) : null)

export type NightInfo = {
  title: string
  /** ISO start, for working out what is on now. */
  date: string
  /** The start as minutes past midnight in Whistler. */
  clock: number
  end: number | null
  where: string
}

const nightInfo = (e: Event): NightInfo => ({ title: e.title, date: e.date, clock: startClock(e.date), end: endOffset(e), where: locationOf(e) })

const getEvent = (payload: Payload, id: number | string) =>
  // Drafts too: the night is planned long before it is announced.
  payload.findByID({ collection: 'events', id, depth: 1, draft: true, overrideAccess: true, joins: false }).catch(() => null)

export type RunSheetData = { eventId: number; night: NightInfo; names: string[]; venueNotes: { loadIn: string; curfew: string }; items: RunItem[]; rev: number; shareKey: string | null }

/** Everything the Run sheet tab needs. */
export async function loadRunSheet(payload: Payload, eventId: number | string): Promise<RunSheetData | null> {
  const [event, doc] = await Promise.all([getEvent(payload, eventId), findPlan(payload, 'run-sheets', eventId)])
  if (!event) return null
  const venue = venueOf(event.venue)
  return {
    eventId: event.id,
    night: nightInfo(event),
    names: lineupNames(event as HomeEvent),
    venueNotes: { loadIn: venue?.teamNotes?.loadIn?.trim() || '', curfew: venue?.teamNotes?.curfew?.trim() || '' },
    items: (doc?.items as RunItem[] | undefined) ?? [],
    rev: doc?.rev ?? 0,
    shareKey: doc?.shareKey || null,
  }
}

/** What someone with the crew link sees, or null when the link is wrong, switched off, or the feature is off. */
export async function loadCrewSheet(payload: Payload, key: string): Promise<{ night: NightInfo; items: RunItem[] } | null> {
  if (!/^[0-9a-f]{32}$/.test(key) || !(await isFeatureOn(payload, 'runSheet'))) return null
  const { docs } = await payload.find({ collection: 'run-sheets', where: { shareKey: { equals: key } }, limit: 1, depth: 0, overrideAccess: true })
  const event = docs[0] && (await getEvent(payload, docs[0].event as number))
  return event ? { night: nightInfo(event), items: crewSheet(docs[0].items as RunItem[]) } : null
}

export type ForecastData = {
  eventId: number
  title: string
  ended: boolean
  tiers: SellableTier[]
  /** Dollars per ticket. */
  bookingFee: number
  actuals: Actuals
  /** What really came in and went out, in cents, for looking back once the night has ended. */
  result: { ticketIncome: number; otherIncome: number; fees: number; costs: number; profit: number }
  plan: MoneyPlan
  rev: number
}

/** Everything the Forecast tab needs: the saved plan beside real sales and logged costs. */
export async function loadForecast(payload: Payload, eventId: number | string, now = new Date()): Promise<ForecastData | null> {
  const event = await getEvent(payload, eventId)
  if (!event) return null
  const forEvent = { where: { event: { equals: event.id } }, pagination: false, depth: 0, overrideAccess: true } as const
  const [saved, tierDocs, orders, entries, sold, settings] = await Promise.all([
    loadPlan<MoneyPlan>(payload, 'money-plans', event.id),
    payload.find({ ...forEvent, collection: 'ticket-tiers', sort: 'sortOrder' }),
    payload.find({ ...forEvent, collection: 'orders', where: { and: [forEvent.where, { status: { in: ['paid', 'comp', 'refunded'] } }] } }),
    payload.find({ ...forEvent, collection: 'ledger-entries' }),
    payload.count({ collection: 'tickets', where: { and: [forEvent.where, { status: { in: ['valid', 'checked-in'] } }] }, overrideAccess: true }),
    getTicketingSettings(payload),
  ])
  const orderRows: OrderRow[] = orders.docs.map((o) => ({ ...o, event: event.id, ticketCount: 0 }))
  const entryRows: EntryRow[] = entries.docs.map((e) => ({ ...e, event: event.id }))
  const { totals } = summarize(orderRows, entryRows, {})

  const logged: Actuals['logged'] = {}
  for (const e of entries.docs) if (e.type === 'expense') logged[e.category as CostCategory] = (logged[e.category as CostCategory] ?? 0) + toCents(e.amount)

  const tiers = tierDocs.docs.filter((t) => t.active !== false).map(({ name, price, capacity }) => ({ name, price, capacity }))
  const ticketIncome = totals.ticketSales - totals.refunds
  return {
    eventId: event.id,
    title: event.title,
    // With no end time set, a night isn't over the moment it starts.
    ended: event.endDate ? new Date(event.endDate) <= now : hasEnded(event, now),
    tiers,
    bookingFee: settings.bookingFeePerTicket / 100,
    actuals: { sold: sold.totalDocs, income: ticketIncome, fees: totals.squareFees, logged },
    result: { ticketIncome, otherIncome: totals.otherIncome, fees: totals.squareFees, costs: totals.expenses, profit: ticketIncome + totals.otherIncome - totals.squareFees - totals.expenses },
    plan: saved?.value ?? startingPlan({ venueCapacity: venueOf(event.venue)?.capacity, tiers }),
    rev: saved?.rev ?? 0,
  }
}
