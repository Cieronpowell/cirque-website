import type { Where } from 'payload'

/** How long after an event starts (or ends, if it has an end date) it still counts as upcoming. */
export const GRACE_HOURS = 6

/** The moment before which an event counts as past. Independent of the server's time zone. */
export function upcomingCutoff(now: Date = new Date()) {
  return new Date(now.getTime() - GRACE_HOURS * 3_600_000).toISOString()
}

/** Events still on: end date (or start date when there is none) after the cutoff. */
export function upcomingWhere(now?: Date): Where {
  const cutoff = upcomingCutoff(now)
  return {
    or: [
      { endDate: { greater_than_equal: cutoff } },
      { and: [{ endDate: { exists: false } }, { date: { greater_than_equal: cutoff } }] },
    ],
  }
}

/** The exact opposite of upcomingWhere, so no event is in both lists or neither. */
export function pastWhere(now?: Date): Where {
  const cutoff = upcomingCutoff(now)
  return {
    or: [
      { endDate: { less_than: cutoff } },
      { and: [{ endDate: { exists: false } }, { date: { less_than: cutoff } }] },
    ],
  }
}

/** Whether an event is over, by the same rule as pastWhere: its end (or start) is before the cutoff. */
export function hasEnded(event: { date: string; endDate?: string | null }, now?: Date) {
  return (event.endDate || event.date) < upcomingCutoff(now)
}

type Sortable = { date: string; featured?: boolean | null }

/** Featured events first, then by date. Used for the homepage Upcoming row. */
export function featuredFirst<T extends Sortable>(events: T[]): T[] {
  return [...events].sort(
    (a, b) => Number(!!b.featured) - Number(!!a.featured) || a.date.localeCompare(b.date),
  )
}
