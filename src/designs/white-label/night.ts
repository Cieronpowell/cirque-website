import { lineupNames } from '@/components/EventStub'
import type { Event } from '@/payload-types'
import { eventDateParts } from '@/lib/format'
import { placeOf } from '@/lib/venues'

/** What the record says. Everything on the page and pressed into the vinyl comes from here. */
export type Night = {
  presents: string
  name: string
  /** e.g. "Monday 18 January" */
  when: string
  day: string
  month: string
  venue: string
  city: string
  lineup: string[]
  /** The event's own page, or the events list until it has one. */
  href: string
}

/** The night as Cieron gave it, used until the event is added in the admin. */
export const CAMUKG: Night = {
  presents: 'Whis presents',
  name: 'CAMUKG',
  when: 'Monday 18 January',
  day: '18',
  month: 'JAN',
  venue: 'Après Après',
  city: 'Whistler, BC',
  lineup: ['Ruffneck', 'Suski', 'CAMUKG'],
  href: '/events',
}

type NightEvent = Pick<Event, 'title' | 'slug' | 'date' | 'venue' | 'city' | 'djs' | 'lineup'>

const longDay = (iso: string) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Vancouver',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).formatToParts(new Date(iso))
  const get = (type: string) => parts.find((p) => p.type === type)?.value
  return `${get('weekday')} ${get('day')} ${get('month')}`
}

/** Fills the night from the event in the admin, once there is one with CAMUKG in its title. */
export function nightFrom(events: NightEvent[]): Night {
  const event = events.find((e) => /camukg/i.test(e.title))
  if (!event) return CAMUKG
  const { day, month } = eventDateParts(event.date)
  const place = placeOf(event)
  const names = lineupNames(event)
  return {
    ...CAMUKG,
    when: longDay(event.date),
    day: String(Number(day)),
    month,
    venue: place.name || CAMUKG.venue,
    city: place.city || CAMUKG.city,
    lineup: names.length ? names : CAMUKG.lineup,
    href: event.slug ? `/events/${event.slug}` : CAMUKG.href,
  }
}
