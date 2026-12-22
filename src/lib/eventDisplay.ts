import type { TierState } from './ticketing/availability'

const TZ = 'America/Vancouver'

/** Splits events (already in date order) into month groups by their Whistler date, e.g. "December 2026". */
export function groupByMonth<T extends { date: string }>(events: T[], timeZone = TZ) {
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone, month: 'long', year: 'numeric' })
  const groups: { label: string; events: T[] }[] = []
  for (const e of events) {
    const label = fmt.format(new Date(e.date))
    const last = groups[groups.length - 1]
    if (last?.label === label) last.events.push(e)
    else groups.push({ label, events: [e] })
  }
  return groups
}

/** What a month's heading says: "January", or "January 2027" when that isn't this year in Whistler. */
export function monthHeading(label: string, now = new Date(), timeZone = TZ) {
  const [month, year] = label.split(' ')
  const thisYear = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric' }).format(now)
  return year === thisYear ? month : label
}

type TierLike = { name: string; price: number; state: TierState }

/**
 * What the phone "Buy tickets" bar says: the tier on sale now and its price, or that the night is
 * sold out. Null when no tier is on sale or sold out (nothing to buy yet).
 */
export function currentTier(tiers: TierLike[]): { name: string; price: number } | 'sold-out' | null {
  const open = tiers.find((t) => t.state === 'on-sale')
  if (open) return { name: open.name, price: open.price }
  // Sold out only if something actually sold out; tiers that simply stopped selling are not.
  const done = tiers.every((t) => t.state === 'sold-out' || t.state === 'ended')
  if (tiers.length && done && tiers.some((t) => t.state === 'sold-out')) return 'sold-out'
  return null
}
