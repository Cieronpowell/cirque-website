import type { Event } from '@/payload-types'
import { eventDateParts } from './format'

/** What the home page's red band scrolls: the next shows (Whistler dates), then a nudge to sign up. */
export function tickerItems(events: Pick<Event, 'title' | 'date'>[]) {
  const shows = events.map((e) => {
    const d = eventDateParts(e.date)
    return `${e.title} · ${d.weekday} ${Number(d.day)} ${d.month}`
  })
  return [...shows, 'Sign up for presale']
}
