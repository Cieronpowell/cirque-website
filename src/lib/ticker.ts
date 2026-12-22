import type { Event } from '@/payload-types'
import { eventDateParts } from './format'

export type TickerItem = { text: string; href: string }

/** What the home page's red band scrolls: the next shows (Whistler dates), then a nudge to sign up. */
export function tickerItems(events: Pick<Event, 'title' | 'date' | 'slug'>[]): TickerItem[] {
  const shows = events.map((e) => {
    const d = eventDateParts(e.date)
    return { text: `${e.title} · ${d.weekday} ${Number(d.day)} ${d.month}`, href: `/events/${e.slug}` }
  })
  return [...shows, { text: 'Sign up for presale', href: '/signup' }]
}
