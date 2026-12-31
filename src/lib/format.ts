const TZ = 'America/Vancouver'

/** Splits an event date into the stacked label on the event card (e.g. SAT / JAN / 17 / 2027). */
export function eventDateParts(iso: string, timeZone = TZ) {
  const d = new Date(iso)
  const part = (opts: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-CA', { timeZone, ...opts }).format(d)
  return {
    weekday: part({ weekday: 'short' }).replace('.', '').toUpperCase(),
    month: part({ month: 'short' }).replace('.', '').toUpperCase(),
    day: part({ day: '2-digit' }),
    year: part({ year: 'numeric' }),
  }
}

/** Long, human date and time for the event page, in Whistler time. */
export function formatEventDateTime(iso: string, timeZone = TZ) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso))
}

/** Just the start time in Whistler, e.g. "10 PM" or "9:30 PM". */
export function formatEventTime(iso: string, timeZone = TZ) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' }).formatToParts(new Date(iso))
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('hour')}${get('minute') === '00' ? '' : `:${get('minute')}`} ${get('dayPeriod')}`
}

/** The day of the week in Whistler, e.g. "Tuesday". */
export function formatWeekday(iso: string, timeZone = TZ) {
  return new Intl.DateTimeFormat('en-CA', { timeZone, weekday: 'long' }).format(new Date(iso))
}

/** A day on its own, e.g. "December 23, 2026", in Whistler time. */
export function formatDate(iso: string, timeZone = TZ) {
  return new Intl.DateTimeFormat('en-CA', { timeZone, dateStyle: 'long' }).format(new Date(iso))
}

export function formatPrice(amount: number | null | undefined) {
  if (amount == null) return null
  return new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }).format(amount)
}

/** Venue and city on one line, skipping whichever is empty. */
export function eventLocation(venue?: string | null, city?: string | null) {
  return [venue, city].filter((v) => v && v.trim()).join(' • ')
}

const CATEGORY_LABELS: Record<string, string> = {
  'club-nights': 'Underground',
  festival: 'Summer Series',
  promotions: 'Guest DJs',
  events: 'Pop Up',
}

/** Short label for an event's category, as printed on ticket stubs. */
export function categoryLabel(category: string | null | undefined) {
  return (category && CATEGORY_LABELS[category]) || 'Event'
}

/** Minutes the zone is ahead of UTC at this instant (negative for Whistler). */
function zoneOffsetMinutes(at: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(at))
  const n = (type: string) => Number(parts.find((p) => p.type === type)!.value)
  const wall = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second'))
  return Math.round((wall - Math.floor(at / 1000) * 1000) / 60000)
}

/**
 * Reads a `datetime-local` value ("2027-01-16T22:00") as Whistler wall-clock time
 * and returns the matching ISO instant, whatever zone the browser is in.
 * Returns '' for an empty or unreadable value.
 */
export function wallTimeToIso(local: string, timeZone = TZ) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(local)
  if (!m) return ''
  const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])
  // Near a clock change the offset at the first guess can be off by an hour, so try both.
  const first = guess - zoneOffsetMinutes(guess, timeZone) * 60000
  const second = guess - zoneOffsetMinutes(first, timeZone) * 60000
  const fits = (at: number) => at + zoneOffsetMinutes(at, timeZone) * 60000 === guess
  // A time skipped when clocks spring forward doesn't exist; use the later reading.
  const at = fits(first) ? first : fits(second) ? second : Math.max(first, second)
  return new Date(at).toISOString()
}
