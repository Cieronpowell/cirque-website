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
