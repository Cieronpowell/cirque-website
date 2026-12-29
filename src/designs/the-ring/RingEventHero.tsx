import type { Event } from '@/payload-types'
import { categoryLabel } from '@/lib/format'
import { dateInSand, nightOfEvent } from './lib/night'
import { placeOf } from '@/lib/venues'
import { Plate, Scene } from './parts'

/** The top of an event page: its own figure, with its date in sand. */
export function RingEventHero({ event, onSale }: { event: Event; onSale: boolean }) {
  const night = nightOfEvent(event)
  const { name, city } = placeOf(event)
  return (
    <Scene
      spec={{ night, text: dateInSand(event.date) }}
      className="flex min-h-svh flex-col justify-end px-5 pb-24 pt-20 md:px-10 md:pb-14 md:pt-28"
    >
      <div className="mx-auto grid w-full max-w-7xl items-center gap-6 md:grid-cols-2">
        <Plate className="mx-auto w-[min(82vw,42svh)] md:order-2 md:w-[min(42vw,74svh)]" />
        <div className="relative">
          <p className="font-bold text-bulb">{[categoryLabel(event.category), name || city].filter(Boolean).join(' at ')}</p>
          <h1 className="mt-2 text-balance font-display text-[clamp(2.3rem,10vw,5.5rem)] leading-[1.02] text-cream">{event.title}</h1>
          {event.summary && <p className="mt-4 max-w-xl text-lg text-cream/90">{event.summary}</p>}
          {/* Phones have the buy bar at the bottom of the screen. */}
          {onSale && (
            <a href="#tickets" className="tracked mt-6 hidden bg-circus px-7 py-4 font-bold text-cream hover:bg-flare md:inline-block">
              Tickets
            </a>
          )}
        </div>
      </div>
    </Scene>
  )
}
