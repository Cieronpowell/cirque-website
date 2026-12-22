import { EVENT_CATEGORIES } from '@/collections/Events'
import { validateEndDate, validateTicketLimit, validateUrl } from '@/lib/validators'

/** What the Add-an-event flow sends to the server. */
export type NewEventInput = {
  title: string
  /** ISO date-times. */
  date: string
  endDate?: string | null
  category: (typeof EVENT_CATEGORIES)[number]['value']
  /** A venue the team has used before, or a new one made here. */
  venue?: VenueInput | null
  summary?: string | null
  /** A media id, uploaded first. */
  image?: number | null
  /** Running order. A DJ who already has a profile, or a new one made with just a name and link. */
  lineup: LineupEntry[]
  tickets: TicketsInput
  publish: boolean
}

export type VenueInput = { id: number } | { newVenue: { name: string; address?: string | null; capacity?: number | null } }

export type LineupEntry = { id: number; name?: string } | { newDj: { name: string; link?: string | null } }

export type TierInput = { name: string; price: number; capacity: number; /** Most one person can buy; blank = no limit. */ maxPerBuyer?: number | null }

export type TicketsInput = { mode: 'tiers'; tiers: TierInput[] } | { mode: 'link'; url: string } | { mode: 'none' }

export const STEPS = ['When and where', 'Lineup', 'Tickets', 'Check and publish'] as const

/** Which step each field lives on, so an error can send people back to it. */
const FIELD_STEP: Record<string, number> = { title: 0, date: 0, endDate: 0, category: 0, venue: 0, lineup: 1, tickets: 2 }

export type Errors = Record<string, string>

const isCategory = (v: unknown): v is NewEventInput['category'] => EVENT_CATEGORIES.some((c) => c.value === v)
const validDate = (v: unknown) => typeof v === 'string' && !Number.isNaN(new Date(v).getTime())

const isText = (v: unknown) => typeof v === 'string'
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const textOrEmpty = (v: unknown) => v == null || isText(v)

/**
 * Whether the data has the right types, so the checks below can read it without crashing. It leaves out
 * `publish`, which is only read as yes or no, and `tickets.mode` and a tier's price and capacity, where
 * validateNewEvent copes with any type.
 */
export function isNewEventShape(v: unknown): v is Partial<NewEventInput> {
  if (!isObject(v)) return false
  if (![v.title, v.date, v.endDate, v.category, v.summary].every(textOrEmpty)) return false
  if (v.image != null && !Number.isInteger(v.image)) return false
  if (v.venue != null) {
    if (!isObject(v.venue)) return false
    if ('newVenue' in v.venue) {
      const n = v.venue.newVenue
      if (!isObject(n) || !textOrEmpty(n.name) || !textOrEmpty(n.address)) return false
    }
  }
  const { lineup, tickets } = v
  if (lineup != null) {
    if (!Array.isArray(lineup)) return false
    const ok = (e: unknown) =>
      isObject(e) && (!('newDj' in e) || (isObject(e.newDj) && textOrEmpty(e.newDj.name) && textOrEmpty(e.newDj.link)))
    if (!lineup.every(ok)) return false
  }
  if (tickets != null) {
    if (!isObject(tickets) || !textOrEmpty(tickets.url)) return false
    if (tickets.tiers != null && !(Array.isArray(tickets.tiers) && tickets.tiers.every((t) => isObject(t) && textOrEmpty(t.name)))) return false
  }
  return true
}

/** Plain-language problems, keyed by field (tier fields as `tiers.0.price`). Empty when all good. */
export function validateNewEvent(input: Partial<NewEventInput>): Errors {
  const e: Errors = {}
  if (!input.title?.trim()) e.title = 'Give the event a name.'
  if (!validDate(input.date)) e.date = 'Pick when doors open.'
  if (input.endDate) {
    if (!validDate(input.endDate)) e.endDate = 'Pick a finish time, or leave it blank.'
    else if (validateEndDate(input.endDate, input.date) !== true) e.endDate = 'It has to finish after it starts.'
  }
  if (!isCategory(input.category)) e.category = 'Pick what kind of night it is.'
  const v = input.venue
  if (v && 'newVenue' in v) {
    if (!v.newVenue.name?.trim()) e.venue = 'Give the new venue a name.'
    else if (v.newVenue.capacity != null && !(Number.isInteger(v.newVenue.capacity) && v.newVenue.capacity > 0))
      e.venue = 'Capacity should be a whole number, e.g. 300.'
  } else if (v && !Number.isInteger(v.id)) e.venue = 'That venue could not be found.'

  ;(input.lineup ?? []).forEach((entry, i) => {
    if ('newDj' in entry) {
      if (!entry.newDj.name?.trim()) e[`lineup.${i}`] = 'A new DJ needs a name.'
      else if (entry.newDj.link && validateUrl(entry.newDj.link) !== true) e[`lineup.${i}`] = `Check ${entry.newDj.name}'s link: it should start with https://`
    } else if (!Number.isInteger(entry.id)) {
      e[`lineup.${i}`] = 'That DJ could not be found.'
    }
  })

  const t = input.tickets
  if (!t) e.tickets = 'Choose how tickets are sold.'
  else if (t.mode === 'link') {
    if (!t.url?.trim() || validateUrl(t.url) !== true) e.tickets = 'Paste the full ticket link, starting with https://'
  } else if (t.mode === 'tiers') {
    if (!t.tiers?.length) e.tickets = 'Add at least one ticket, or pick "Not on sale yet".'
    t.tiers?.forEach((tier, i) => {
      if (!tier.name?.trim()) e[`tiers.${i}.name`] = 'Name this ticket, e.g. Early bird.'
      if (!(Number.isFinite(tier.price) && tier.price >= 0)) e[`tiers.${i}.price`] = 'Enter a price, e.g. 25.'
      if (!(Number.isInteger(tier.capacity) && tier.capacity > 0)) e[`tiers.${i}.capacity`] = 'How many can be sold?'
      if (validateTicketLimit(tier.maxPerBuyer) !== true) e[`tiers.${i}.maxPerBuyer`] = 'Use a whole number, or leave it blank.'
    })
  } else if (t.mode !== 'none') e.tickets = 'Choose how tickets are sold.'
  return e
}

/** The step (0-based) with the first problem, or null when there are none. */
export function firstStepWithError(errors: Errors): number | null {
  const steps = Object.keys(errors).map((k) => {
    const head = k.split('.')[0]
    return head === 'tiers' ? 2 : (FIELD_STEP[head] ?? 0)
  })
  return steps.length ? Math.min(...steps) : null
}

/** Errors that belong to one step, for showing them there. */
export function errorsForStep(errors: Errors, step: number): Errors {
  return Object.fromEntries(Object.entries(errors).filter(([k]) => firstStepWithError({ [k]: '' }) === step))
}

/** Puts a new DJ's one link in the right profile field. */
export function linkField(link?: string | null): Record<string, string> {
  const url = link?.trim()
  if (!url) return {}
  let host = ''
  try {
    host = new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return {}
  }
  if (host.endsWith('instagram.com')) return { instagram: url }
  if (host.endsWith('soundcloud.com')) return { soundcloud: url }
  if (host.endsWith('spotify.com')) return { spotify: url }
  if (host.endsWith('mixcloud.com')) return { mixcloud: url }
  if (host === 'ra.co' || host.endsWith('residentadvisor.net')) return { residentAdvisor: url }
  return { website: url }
}

/** Event fields for Payload, given the venue id and the DJ ids in running order. */
export function eventData(input: NewEventInput, djIds: number[], venueId: number | null = null) {
  return {
    title: input.title.trim(),
    date: new Date(input.date).toISOString(),
    endDate: input.endDate ? new Date(input.endDate).toISOString() : null,
    category: input.category,
    venue: venueId,
    summary: input.summary?.trim() || null,
    image: input.image ?? null,
    djs: djIds,
    ticketUrl: input.tickets.mode === 'link' ? input.tickets.url.trim() : null,
    _status: input.publish ? ('published' as const) : ('draft' as const),
  }
}

/** One line for the Check step, e.g. "Early bird $20 (50), Tier 1 $28 (150)". */
export function ticketSummary(t: TicketsInput): string {
  if (t.mode === 'link') return `Sold on another site: ${t.url}`
  if (t.mode === 'none') return 'Not on sale yet'
  const money = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`
  return t.tiers.map((tier) => `${tier.name} ${money(tier.price)} (${tier.capacity}${tier.maxPerBuyer ? `, max ${tier.maxPerBuyer} each` : ''})`).join(', ')
}
