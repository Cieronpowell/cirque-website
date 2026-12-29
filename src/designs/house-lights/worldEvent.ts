import type { WorldEvent } from './engine/types'
import type { Event } from '@/payload-types'
import { eventDateParts } from '@/lib/format'
import { mediaOf } from '@/lib/media'
import { placeOf } from '@/lib/venues'

/** What a poster in the 3D ring says about an event, with its date in Whistler time. */
export function worldEvent(event: Pick<Event, 'slug' | 'title' | 'date' | 'image' | 'venue' | 'city'>): WorldEvent {
  const { weekday, day, month } = eventDateParts(event.date)
  const { name, city } = placeOf(event)
  const image = mediaOf(event.image)
  return {
    slug: event.slug ?? '',
    title: event.title,
    weekday,
    day,
    month,
    where: name || city || '',
    image: image && (image.srcSet?.split(', ')[1]?.split(' ')[0] || image.url),
  }
}
