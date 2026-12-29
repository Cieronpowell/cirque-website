import type { Event } from '@/payload-types'
import { eventDateParts } from '@/lib/format'
import { mediaOf } from '@/lib/media'
import { placeOf } from '@/lib/venues'

/** The little an event needs to be a poster on the wall. Plain data, so it can be sent to the browser. */
export type DamageEvent = {
  title: string
  href: string
  weekday: string
  day: string
  month: string
  place: string
  image: string | null
}

export function damageEvents(events: Event[]): DamageEvent[] {
  return events.slice(0, 3).map((e) => {
    const { weekday, day, month } = eventDateParts(e.date)
    const { name, city } = placeOf(e)
    return { title: e.title, href: `/events/${e.slug}`, weekday, day, month, place: name || city || 'Whistler', image: mediaOf(e.image)?.url ?? null }
  })
}
