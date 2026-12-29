import { lineupNames, sellsTickets } from '@/components/EventStub'
import type { Event } from '@/payload-types'
import { hasEnded } from '@/lib/eventQueries'
import { categoryLabel, eventDateParts } from '@/lib/format'
import { placeOf } from '@/lib/venues'

/** One night, as the record tells it. */
export type Night = {
  title: string
  /** e.g. "Monday 18 January" */
  when: string
  day: string
  month: string
  place: string
  lineup: string[]
  href: string
  /** What its button says. */
  action: 'Tickets' | 'Details' | 'All events'
}

/** The night this design is for, as Cieron gave it. Used until the event is added in the admin. */
export const STAR = 'CAMUKG'
export const PRESENTS = 'Whis presents'
export const CAMUKG: Night & { date: string } = {
  date: '2027-01-19T05:00:00.000Z',
  title: 'CAMUKG',
  when: 'Monday 18 January',
  day: '18',
  month: 'JAN',
  place: 'Après Après',
  lineup: ['Ruffneck', 'Suski', 'CAMUKG'],
  href: '/events',
  action: 'All events',
}

export type NightEvent = Pick<
  Event,
  | 'title'
  | 'slug'
  | 'date'
  | 'category'
  | 'venue'
  | 'city'
  | 'djs'
  | 'lineup'
  | 'ticketUrl'
  | 'ticketTiers'
>

const isStar = (e: { title: string }) => e.title.toUpperCase().includes(STAR)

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

export function nightOf(event: NightEvent): Night {
  const { day, month } = eventDateParts(event.date)
  const { name, city } = placeOf(event)
  return {
    title: event.title,
    when: longDay(event.date),
    day: String(Number(day)),
    month,
    place: name || city || categoryLabel(event.category),
    lineup: lineupNames(event),
    href: event.slug ? `/events/${event.slug}` : '/events',
    action: sellsTickets(event) ? 'Tickets' : 'Details',
  }
}

/**
 * The homepage's nights in date order, with this design's own night always among them until it's over.
 * `events` are the ones the homepage would show, `upcoming` is everything still to come.
 */
export function nights(
  events: NightEvent[],
  upcoming: NightEvent[],
  now = new Date(),
): { night: Night; star: boolean }[] {
  const listed = upcoming.find(isStar)
  const others = events.filter((e) => !isStar(e)).slice(0, 2)
  const all = others.map((e) => ({ date: e.date, night: nightOf(e), star: false }))
  if (listed) {
    const night = nightOf(listed)
    all.push({
      date: listed.date,
      star: true,
      night: {
        ...night,
        title: CAMUKG.title,
        lineup: night.lineup.length ? night.lineup : CAMUKG.lineup,
        place: placeOf(listed).name || CAMUKG.place,
      },
    })
  } else if (!hasEnded(CAMUKG, now)) {
    const { date, ...night } = CAMUKG
    all.push({ date, night, star: true })
  }
  return all
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(({ night, star }) => ({ night, star }))
}
