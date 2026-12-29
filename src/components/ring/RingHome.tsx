import Link from 'next/link'

import { lineupNames, sellsTickets } from '@/components/EventStub'
import { ArrowIcon } from '@/components/Icons'
import { NewsletterForm } from '@/components/NewsletterForm'
import { Socials } from '@/components/Socials'
import { getDJs, getHomepageEvents, getSiteSettings, legalPagesOn } from '@/lib/data'
import { populated } from '@/lib/djs'
import { eventDateParts, formatEventDateTime } from '@/lib/format'
import { figureFor } from '@/lib/ring/figure'
import { dateInSand, nightOfEvent, type Night } from '@/lib/ring/night'
import { scoreFor, STYLE_NAMES } from '@/lib/ring/score'
import { placeOf } from '@/lib/venues'
import { NameWall } from './NameWall'
import { Plate, Scene } from './Scene'
import { SoundButton, SoundHint } from './SoundButton'
import { YourShape } from './YourShape'

/** "Dec 31" */
function shortDate(iso: string) {
  const { month, day } = eventDateParts(iso)
  return `${month[0]}${month.slice(1).toLowerCase()} ${Number(day)}`
}

/** The name on two lines, as it is spelled in sand. */
const NAME_IN_SAND = 'The Cirque'.replace(' ', '|')

/** The house sound, for when nothing is announced and for the parts of the page about the Cirque itself. */
const HOUSE: Night = {
  id: 'the-cirque',
  title: 'The Cirque',
  figure: { folds: 8, k1: 21, k2: 34, mix: 0.9, turn: 0 },
  score: scoreFor('the-cirque', ['UKG']),
}

/**
 * The homepage as one ring of sand that moves to music. Each part of the page is a scene: the sand
 * spells the name, then each night's date inside that night's own figure, then whatever you type.
 */
export async function RingHome() {
  const [settings, events, everyone, legal] = await Promise.all([getSiteSettings(), getHomepageEvents(4), getDJs(), legalPagesOn()])
  const booked = new Set(events.flatMap((e) => populated(e.djs).map((d) => d.id)))
  const names = everyone.filter((d) => d.slug && (d.resident || booked.has(d.id))).slice(0, 9)
  const [first] = events
  const opening = first ? { ...nightOfEvent(first), figure: HOUSE.figure } : HOUSE

  return (
    <>
      <Scene
        spec={{ night: { ...opening, id: `door:${opening.id}` }, text: NAME_IN_SAND }}
        className="flex min-h-svh flex-col items-center justify-center gap-5 px-4 pb-24 pt-20 text-center md:gap-7 md:pb-24 md:pt-24"
      >
        <div className="relative">
          <Plate className="w-[min(88vw,56svh)] md:w-[min(66svh,80vw)]" />
          <h1 className="ring-spelled absolute inset-0 flex flex-col items-center justify-center font-display text-7xl leading-none text-cream md:text-9xl">
            <span className="text-4xl md:text-6xl">The</span> Cirque
          </h1>
        </div>
        <div className="flex flex-col items-center gap-4 md:flex-row md:gap-8">
          <SoundButton closed="Let the sound in" />
          <SoundHint />
          {first && (
            <Link href={`/events/${first.slug}`} className="min-h-6 max-w-80 text-balance text-cream underline decoration-cream/40 underline-offset-4 hover:decoration-cream">
              Next up: {first.title}, {shortDate(first.date)}
            </Link>
          )}
        </div>
      </Scene>

      {events.map((event, i) => {
        const night = nightOfEvent(event)
        const { name, city } = placeOf(event)
        const bill = lineupNames(event)
        return (
          <Scene
            key={event.id}
            label={event.title}
            spec={{ night, text: dateInSand(event.date), tilt: 0.42 }}
            className="flex min-h-[108svh] items-center px-5 py-16 md:px-10"
          >
            <div className="mx-auto grid w-full max-w-7xl items-center gap-8 md:grid-cols-2 md:gap-10">
              <Plate className={`mx-auto w-[min(88vw,52svh)] md:w-[min(44vw,78svh)] ${i % 2 ? '' : 'md:order-2'}`} />
              <div data-testid="ring-night" className="relative">
                <p className="font-bold text-bulb">{formatEventDateTime(event.date)}</p>
                <h2 className="mt-2 text-balance font-display text-[clamp(2.2rem,9.5vw,5.25rem)] leading-[1.02] text-cream">{event.title}</h2>
                <p className="mt-3 text-lg text-cream/90">{[name, name === city ? null : city].filter(Boolean).join(', ')}</p>
                {bill.length > 0 && <p className="mt-2 text-lg font-bold text-cream">{bill.join(', ')}</p>}
                <p className="mt-2 text-sm text-dust">
                  Sounds like {STYLE_NAMES[night.score.style]}, {night.score.bpm} BPM
                </p>
                <Link
                  href={`/events/${event.slug}`}
                  className="tracked mt-6 inline-flex min-h-14 items-center gap-3 bg-circus px-7 text-sm font-bold text-cream hover:bg-flare"
                >
                  {sellsTickets(event) ? 'Tickets' : 'Details'} <ArrowIcon className="h-5 w-5" />
                </Link>
              </div>
            </div>
          </Scene>
        )
      })}
      {events.length === 0 && (
        <Scene spec={{ night: HOUSE, tilt: 0.5 }} className="flex min-h-svh flex-col items-center justify-center px-5 text-center">
          <Plate className="w-[min(80vw,50svh)]" />
          <p className="mt-4 text-xl text-cream">New dates are coming soon. Sign up below to hear first.</p>
        </Scene>
      )}

      {names.length > 0 && (
        <Scene spec={{ night: HOUSE, tilt: 1.12, dim: 0.26, mood: 'break' }} label="DJs" className="[overflow-x:clip] px-5 py-24 md:px-10">
          <div className="pointer-events-none absolute inset-0 -z-10">
            <Plate className="sticky top-[18svh] mx-auto w-[150vw] max-w-none -translate-x-[calc((150vw-100vw)/2)] md:w-[96vw] md:translate-x-0" />
          </div>
          <div className="mx-auto max-w-7xl">
            <h2 className="text-balance font-display text-4xl text-cream md:text-6xl">Who&apos;s playing</h2>
            <p className="mt-3 text-lg text-cream/90">Tap a name to hear what they play.</p>
            <NameWall djs={names.map((d) => ({ id: d.id, slug: d.slug!, name: d.name, genres: d.genres ?? [] }))} />
            <Link href="/djs" className="mt-6 inline-block py-2 text-cream underline underline-offset-4">
              All DJs
            </Link>
          </div>
        </Scene>
      )}

      <Scene spec={{ night: { ...HOUSE, id: 'your-shape', figure: figureFor('you') }, mood: 'break' }} label="Sign up" className="flex min-h-svh items-center px-5 py-20 md:px-10">
        <div className="mx-auto grid w-full max-w-7xl items-center gap-8 md:grid-cols-2">
          <Plate className="mx-auto w-[min(84vw,46svh)] md:order-2 md:w-[min(42vw,74svh)]" />
          <div>
            <h2 className="text-balance font-display text-4xl leading-tight text-cream md:text-6xl">Your email makes a shape</h2>
            <p className="mt-3 max-w-md text-lg text-cream/90">Every address makes a different one. Type yours in, then send it to hear about new nights first.</p>
            <div className="stub mt-6 max-w-lg bg-cream px-7 py-6 text-stub-ink [--color-circus:var(--color-oxblood)]">
              <YourShape>
                <NewsletterForm privacyLink={legal} />
              </YourShape>
            </div>
          </div>
        </div>
      </Scene>

      <Scene spec={{ night: { ...HOUSE, id: 'lights-up' }, house: 1, text: NAME_IN_SAND, mood: 'street' }} label="About the Cirque" className="px-5 pb-20 pt-16 text-stub-ink md:px-10">
        <div className="mx-auto grid w-full max-w-7xl items-center gap-10 md:grid-cols-2">
          <Plate className="mx-auto w-[min(84vw,48svh)] md:w-[min(42vw,72svh)]" />
          {/* Its own card, so the dark print never depends on the lights being up behind it. */}
          <div className="bg-cream px-6 py-7 md:px-10 md:py-9">
            <h2 className="font-display text-4xl text-oxblood md:text-6xl">Lights up</h2>
            <ul className="mt-6">
              {settings.categories.map((c) => (
                <li key={c.id ?? c.title}>
                  <Link href={c.link || '/events'} className="group flex min-h-16 items-center justify-between gap-4 border-t-2 border-stub-ink/25 py-3">
                    <span>
                      <span className="block text-xl font-bold md:text-2xl">{c.title}</span>
                      {c.subtitle && <span className="block text-sepia">{c.subtitle}</span>}
                    </span>
                    <ArrowIcon className="h-6 w-6 shrink-0 text-oxblood transition-transform group-hover:translate-x-1" />
                  </Link>
                </li>
              ))}
            </ul>
            <Socials links={settings.socials} className="mt-8 [--color-circus:var(--color-oxblood)]" />
          </div>
        </div>
      </Scene>
    </>
  )
}
