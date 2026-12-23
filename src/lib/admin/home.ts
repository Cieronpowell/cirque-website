/**
 * Pure logic behind the admin Home screen: greeting, quick actions, the "Needs you" list,
 * "Coming up" rows and the month's date range. No database access here; see homeData.ts.
 */
import { PHOTO_UPLOAD_PAGE, photoUploadHref } from './photoUpload'
import { hasEnded } from '../eventQueries'
import { dayIn, startOfDayIn } from '../ticketing/accounting'

export { dayIn }

export const TZ = 'America/Vancouver'

/** How far back an ended event can still nag about photos or costs. Older ones are left alone. */
export const NAG_DAYS = 60

export type HomeAction = { href: string; title: string; text: string; primary?: boolean }

/** "What do you want to do?" cards, in the mockup's order. */
export const HOME_ACTIONS: HomeAction[] = [
  {
    href: '/admin/new-event',
    title: 'Add an event',
    text: 'Date, venue, lineup and tickets in four steps',
    primary: true,
  },
  { href: '/admin/collections/djs/create', title: 'Add a DJ', text: 'Profile, photo, links, then add them to a lineup' },
  { href: '/admin/collections/galleries', title: 'Upload photos', text: 'Pick the night, drop in the photos' },
  {
    href: '/admin/collections/ledger-entries/create',
    title: 'Log a cost or takings',
    text: 'Artist fee, venue, door sales, bar',
  },
  { href: '/admin/collections/promo-codes/create', title: 'Make a promo code', text: 'For a DJ, guest list or a sale' },
  { href: '/door', title: 'Open the door scanner', text: 'Check tickets on your phone' },
]

/** The actions to show: Upload photos opens the Add photos page once that feature is on. */
export const homeActions = (bulkUpload = false): HomeAction[] =>
  bulkUpload
    ? HOME_ACTIONS.map((a) =>
        a.title === 'Upload photos' ? { ...a, href: PHOTO_UPLOAD_PAGE, text: 'Drop in a whole night at once' } : a,
      )
    : HOME_ACTIONS

const hourIn = (now: Date, timeZone: string) =>
  Number(new Intl.DateTimeFormat('en-CA', { timeZone, hour: 'numeric', hourCycle: 'h23' }).format(now))

/** "Morning", "Afternoon" or "Evening" by the clock in Whistler. Late night counts as evening. */
export function partOfDay(now: Date, timeZone = TZ) {
  const h = hourIn(now, timeZone)
  if (h >= 5 && h < 12) return 'Morning'
  if (h >= 12 && h < 17) return 'Afternoon'
  return 'Evening'
}

/** A friendly first name from a login email: "cieron.p@x.com" -> "Cieron". */
export function nameFromEmail(email?: string | null) {
  const local = (email ?? '').split('@')[0]?.split(/[._+-]/)[0] ?? ''
  const letters = local.replace(/[^a-zA-Z]/g, '')
  return letters ? letters[0].toUpperCase() + letters.slice(1).toLowerCase() : ''
}

export function greeting(now: Date, email?: string | null, timeZone = TZ) {
  const name = nameFromEmail(email)
  return name ? `${partOfDay(now, timeZone)}, ${name}` : partOfDay(now, timeZone)
}

/** The date line over the greeting, e.g. "SUNDAY 20 DECEMBER". */
export function dateLine(now: Date, timeZone = TZ) {
  const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-CA', { timeZone, ...o }).format(now)
  return `${part({ weekday: 'long' })} ${part({ day: 'numeric' })} ${part({ month: 'long' })}`.toUpperCase()
}

/** Whole Whistler days from today until an event's day: 0 today, 1 tomorrow. */
export function daysUntil(iso: string, now: Date, timeZone = TZ) {
  const a = Date.parse(`${dayIn(now, timeZone)}T00:00:00Z`)
  const b = Date.parse(`${dayIn(new Date(iso), timeZone)}T00:00:00Z`)
  return Math.round((b - a) / 86_400_000)
}

export function whenLabel(days: number) {
  if (days <= 0) return 'tonight'
  if (days === 1) return 'tomorrow'
  return `in ${days} days`
}

/** Short date for list items, e.g. "Jan 17". */
export function shortDate(iso: string, timeZone = TZ) {
  return new Intl.DateTimeFormat('en-US', { timeZone, month: 'short', day: 'numeric' }).format(new Date(iso))
}

/** This month in Whistler: first and last day (for the accounts report) and the UTC start. */
export function monthRange(now: Date, timeZone = TZ) {
  const [y, m] = dayIn(now, timeZone).split('-').map(Number)
  const pad = (n: number) => String(n).padStart(2, '0')
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const from = `${y}-${pad(m)}-01`
  return {
    from,
    to: `${y}-${pad(m)}-${pad(last)}`,
    start: startOfDayIn(from, timeZone),
    name: new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', month: 'long' }).format(new Date(Date.UTC(y, m - 1, 15))),
  }
}

// ---------------------------------------------------------------- events

export type HomeEvent = {
  id: number | string
  title: string
  date: string
  endDate?: string | null
  /** A venue record (populated) or its id; older code passed plain text. */
  venue?: number | string | { name?: string | null } | null
  _status?: 'draft' | 'published' | null
  image?: unknown
  djs?: Array<number | string | { name?: string | null }> | null
  lineup?: Array<{ name?: string | null }> | null
  ticketUrl?: string | null
}

export type HomeTier = { event: number | string | { id: number | string }; capacity: number; active?: boolean | null }
export type HomeGallery = { id: number | string; event?: number | string | { id: number | string } | null; photos?: unknown[] | null }

const idOf = (v: number | string | { id: number | string } | null | undefined) =>
  v == null ? null : String(typeof v === 'object' ? v.id : v)

export const eventHref = (id: number | string) => `/admin/collections/events/${id}`

/** Lineup names in order: DJ profiles first, then other artists. */
export function lineupNames(e: Pick<HomeEvent, 'djs' | 'lineup'>) {
  const djs = (e.djs ?? []).map((d) => (typeof d === 'object' && d ? d.name : null))
  const others = (e.lineup ?? []).map((a) => a.name)
  return [...djs, ...others].filter((n): n is string => Boolean(n && n.trim()))
}

/** The venue's name when it is populated (or plain text), otherwise ''. */
export function venueName(v: HomeEvent['venue']) {
  if (typeof v === 'string') return v.trim()
  return (v && typeof v === 'object' && v.name?.trim()) || ''
}

const hasLineup = (e: HomeEvent) => (e.djs?.length ?? 0) + (e.lineup?.length ?? 0) > 0

export type NeedsItem = { kind: 'Problem' | 'Draft' | 'Missing' | 'Photos' | 'Money' | 'Backups'; text: string; href: string; action: string }

/**
 * What needs someone's attention, most urgent first: upcoming drafts, then live events missing a
 * poster or lineup, then events that ended in the last NAG_DAYS with an empty gallery or no costs.
 */
export function needsYou(
  input: { events: HomeEvent[]; galleries: HomeGallery[]; eventsWithCosts: Array<number | string>; bulkUpload?: boolean },
  now: Date,
): NeedsItem[] {
  const upcoming = input.events.filter((e) => !hasEnded(e, now)).sort((a, b) => a.date.localeCompare(b.date))
  const since = now.getTime() - NAG_DAYS * 86_400_000
  const ended = input.events
    .filter((e) => e._status !== 'draft' && hasEnded(e, now) && Date.parse(e.endDate || e.date) >= since)
    .sort((a, b) => (b.endDate || b.date).localeCompare(a.endDate || a.date)) // most recently ended first
  const galleryOf = new Map(input.galleries.map((g) => [idOf(g.event), g]))
  const costed = new Set(input.eventsWithCosts.map(String))

  const missing = (e: HomeEvent) => [!e.image && 'a poster', !hasLineup(e) && 'a lineup'].filter(Boolean) as string[]
  const items: NeedsItem[] = []

  for (const e of upcoming.filter((e) => e._status === 'draft')) {
    const gaps = missing(e)
    const extra = gaps.length ? ` It's missing ${gaps.join(' and ')}.` : ''
    items.push({
      kind: 'Draft',
      text: `${e.title} (${shortDate(e.date)}) isn't on the website yet.${extra}`,
      href: eventHref(e.id),
      action: 'Finish it',
    })
  }
  for (const e of upcoming.filter((e) => e._status !== 'draft')) {
    const gaps = missing(e)
    if (gaps.length) {
      items.push({
        kind: 'Missing',
        text: `${e.title} (${shortDate(e.date)}) is live without ${gaps.join(' or ')}.`,
        href: eventHref(e.id),
        action: gaps.length === 1 && gaps[0] === 'a lineup' ? 'Add the lineup' : 'Fill it in',
      })
    }
  }
  for (const e of ended) {
    const g = galleryOf.get(String(e.id))
    if (!g || !(g.photos?.length ?? 0)) {
      items.push({
        kind: 'Photos',
        text: `${e.title} (${shortDate(e.date)}) has ended. Its gallery is empty.`,
        href: g ? (input.bulkUpload ? photoUploadHref(g.id) : `/admin/collections/galleries/${g.id}`) : eventHref(e.id),
        action: 'Add photos',
      })
    }
  }
  for (const e of ended) {
    if (!costed.has(String(e.id))) {
      items.push({
        kind: 'Money',
        text: `${e.title} (${shortDate(e.date)}) has no costs logged.`,
        href: eventHref(e.id),
        action: 'Log costs',
      })
    }
  }
  return items
}

/** Problems listed one by one on Home. When one thing breaks it can raise hundreds, so the rest are counted. */
export const MAX_PROBLEMS = 5

/** Open alerts as "Needs you" items, newest first as given, ahead of everything else. */
export function problemItems(alerts: Array<{ id: number | string; title: string }>, total = alerts.length): NeedsItem[] {
  const shown = alerts.slice(0, MAX_PROBLEMS)
  const items = shown.map(
    (a): NeedsItem => ({ kind: 'Problem', text: a.title, href: `/admin/collections/alerts/${a.id}`, action: 'Take a look' }),
  )
  const more = total - shown.length
  if (more > 0) items.push({ kind: 'Problem', text: `And ${more} more.`, href: '/admin/collections/alerts', action: 'See them all' })
  return items
}

export type ComingUpStatus = 'Draft' | 'Sold out' | 'On sale' | 'Tickets elsewhere' | 'No tickets yet'

export type ComingUpRow = {
  id: string
  href: string
  title: string
  date: string
  venue: string
  lineup: string[]
  sold: number
  capacity: number
  status: ComingUpStatus
}

/** The next `limit` events still on, soonest first. */
export const nextEvents = (events: HomeEvent[], now: Date, limit = 5) =>
  events
    .filter((e) => !hasEnded(e, now))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, limit)

/** Rows for "Coming up": the next `limit` events still on, soonest first, with ticket counts. */
export function comingUp(
  input: { events: HomeEvent[]; tiers: HomeTier[]; soldByEvent: Record<string, number> },
  now: Date,
  limit = 5,
): ComingUpRow[] {
  const capacity: Record<string, number> = {}
  for (const t of input.tiers) {
    if (t.active === false) continue
    const id = idOf(t.event)!
    capacity[id] = (capacity[id] ?? 0) + (t.capacity ?? 0)
  }
  return nextEvents(input.events, now, limit).map((e) => {
    const id = String(e.id)
    const cap = capacity[id] ?? 0
    const sold = input.soldByEvent[id] ?? 0
    let status: ComingUpStatus
    if (e._status === 'draft') status = 'Draft'
    else if (cap > 0 && sold >= cap) status = 'Sold out'
    else if (cap > 0) status = 'On sale'
    else if (e.ticketUrl) status = 'Tickets elsewhere'
    else status = 'No tickets yet'
    return {
      id,
      href: eventHref(e.id),
      title: e.title,
      date: e.date,
      venue: venueName(e.venue),
      lineup: lineupNames(e),
      sold,
      capacity: cap,
      status,
    }
  })
}

/** The line under the greeting, e.g. "Next up: NYE, in 10 days. 212 of 300 tickets sold." */
export function nextUpLine(row: ComingUpRow | undefined, now: Date) {
  if (!row) return null
  const tickets = row.capacity > 0 ? ` ${row.sold} of ${row.capacity} tickets sold.` : ''
  return { title: row.title, href: row.href, rest: `, ${whenLabel(daysUntil(row.date, now))}.${tickets}` }
}

/** Percentage of capacity sold, 0 to 100, for the progress bar. */
export const soldPercent = (sold: number, capacity: number) =>
  capacity > 0 ? Math.min(100, Math.round((sold / capacity) * 100)) : 0
