import Image from 'next/image'
import Link from 'next/link'

import type { Event } from '@/payload-types'
import { eventDateParts } from '@/lib/format'
import { mediaOf } from '@/lib/media'
import { locationOf } from '@/lib/venues'
import { ArrowIcon } from './Icons'

const fallbackBg: Record<Event['category'], string> = {
  'club-nights': 'radial-gradient(circle at 60% 20%, #ff4d4d 0, #7a0a12 35%, #1c0a0b 75%)',
  festival: 'radial-gradient(circle at 50% 30%, #e5383b 0, #5a060c 40%, #120607 80%)',
  promotions: 'radial-gradient(circle at 40% 30%, #c2410c 0, #5a060c 40%, #120607 80%)',
  events: 'radial-gradient(circle at 55% 25%, #9d4edd 0, #4a0e4e 35%, #120607 80%)',
}

export function EventCard({ event }: { event: Event }) {
  const d = eventDateParts(event.date)
  const img = mediaOf(event.image)
  return (
    <Link
      href={`/events/${event.slug}`}
      data-testid="event-card"
      className="group relative flex min-h-64 flex-col justify-end overflow-hidden rounded-lg bg-night text-cream shadow-lg ring-1 ring-ink/20"
    >
      {img ? (
        <Image
          src={img.url}
          alt={img.alt}
          fill
          sizes="(min-width: 768px) 33vw, 100vw"
          className="object-cover transition-transform duration-500 group-hover:scale-105"
        />
      ) : (
        <div className="absolute inset-0" style={{ background: fallbackBg[event.category] }} />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/50 to-transparent" />

      <div className="absolute left-5 top-0 flex flex-col items-center bg-cream px-2 pb-3 pt-1.5 text-center font-bold leading-tight text-ink [clip-path:polygon(0_0,100%_0,100%_100%,50%_85%,0_100%)]">
        <span className="text-xs">{d.weekday}</span>
        <span className="text-xs">{d.month}</span>
        <span className="text-xl">{d.day}</span>
      </div>

      <div className="relative flex items-end justify-between gap-4 p-5">
        <div>
          <h3 className="font-display text-xl uppercase leading-tight md:text-2xl">{event.title}</h3>
          <p className="tracked mt-2 text-xs text-cream/80">{locationOf(event)}</p>
        </div>
        <ArrowIcon className="h-6 w-6 shrink-0 transition-transform group-hover:translate-x-1" />
      </div>
    </Link>
  )
}
