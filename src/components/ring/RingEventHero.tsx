import type { Event } from '@/payload-types'
import { categoryLabel } from '@/lib/format'
import { dateInSand, nightOfEvent } from '@/lib/ring/night'
import { STYLE_NAMES } from '@/lib/ring/score'
import { placeOf } from '@/lib/venues'
import { Plate, Scene } from './Scene'
import { SoundButton } from './SoundButton'

/** The top of an event page: its own figure, with its date in sand, and its sound a tap away. */
export function RingEventHero({ event }: { event: Event }) {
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
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
            <SoundButton closed="Hear this night" />
            <p className="text-sm text-dust">
              {STYLE_NAMES[night.score.style]}, {night.score.bpm} BPM
            </p>
          </div>
        </div>
      </div>
    </Scene>
  )
}
