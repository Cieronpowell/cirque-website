import Link from '@/components/SiteLink'
import type { CSSProperties, ReactNode } from 'react'

import { lineupNames, sellsTickets } from '@/components/EventStub'
import { ArrowIcon } from '@/components/Icons'
import { NewsletterForm } from '@/components/NewsletterForm'
import { Socials } from '@/components/Socials'
import { getGalleries, getResidents, getSiteSettings, legalPagesOn } from '@/lib/data'
import { categoryLabel, eventDateParts } from '@/lib/format'
import { placeOf } from '@/lib/venues'
import { getWorldEvents } from './data'
import type { Event } from '@/payload-types'

/**
 * One stop on the walk through the tent. The section is taller than the screen and its content is
 * pinned while the camera holds still; `screens` is how tall. The 3D room reads `data-chapter` and
 * `data-drift` off the page, so the order here is the order of chapters() in engine/journey.ts.
 */
function Chapter({ id, screens = 1.35, drift, label, className = '', children }: { id: string; screens?: number; drift?: number; label?: string; className?: string; children: ReactNode }) {
  return (
    <section data-chapter={id} data-drift={drift} aria-label={label} style={{ '--screens': screens } as CSSProperties} className="chapter">
      <div className={`chapter-pin mx-auto flex max-w-7xl flex-col px-5 pb-7 pt-20 md:px-10 md:pb-14 md:pt-28 ${className}`}>{children}</div>
    </section>
  )
}

const button = 'tracked inline-flex min-h-12 items-center justify-center gap-3 bg-circus px-6 text-sm font-bold text-cream hover:bg-flare'
const quiet = 'tracked inline-flex min-h-12 items-center justify-center gap-3 border border-cream/50 bg-ink/60 px-6 text-sm font-bold text-cream hover:border-ember'

function EventCopy({ event, big = false }: { event: Event; big?: boolean }) {
  const d = eventDateParts(event.date)
  const { name, city } = placeOf(event)
  const names = lineupNames(event)
  return (
    <>
      <p className="tracked text-xs font-bold text-bulb md:text-sm">
        {d.weekday} {Number(d.day)} {d.month} · {name || city || categoryLabel(event.category)}
      </p>
      <h3 className={`mt-2 font-display leading-[1.02] text-cream ${big ? 'text-4xl md:text-7xl' : 'text-3xl md:text-6xl'}`}>{event.title}</h3>
      {names.length > 0 && <p className="mt-2 line-clamp-2 text-base text-dust md:mt-4 md:text-xl">{names.join(' · ')}</p>}
    </>
  )
}

/** The home page as a walk into the tent: curtain, room, next night, posters, booth, mirror ball, roof. */
export async function BigTopHome() {
  const [settings, events, residents, galleries, legal] = await Promise.all([
    getSiteSettings(),
    getWorldEvents(),
    getResidents(3),
    getGalleries(),
    legalPagesOn(),
  ])
  const [next, ...rest] = events
  return (
    <div className="big-top">
      <Chapter id="door" screens={1.9} drift={0.5} className="items-center justify-end text-center">
        <h1 className="big-top-name mb-8 font-display text-7xl leading-none text-cream md:text-[150px]">
          <span className="block text-4xl md:text-7xl">The</span> Cirque
        </h1>
        <p className="tracked text-sm text-cream md:text-base">Whistler, BC</p>
        {next && (
          <Link href={`/events/${next.slug}`} className={`${button} mt-5 max-w-full`}>
            <span className="truncate">Next: {next.title}</span> <ArrowIcon className="h-5 w-5 shrink-0" />
          </Link>
        )}
        <p aria-hidden className="tracked mt-6 flex flex-col items-center gap-2 text-xs text-dust">
          Scroll to come in
          <span className="scroll-cue block h-9 w-px bg-bulb" />
        </p>
      </Chapter>

      <Chapter id="room" screens={1.7} label="What we do" className="chapter-wide justify-end">
        <ul className="grid grid-cols-2 gap-x-5 md:grid-cols-4 md:gap-x-10">
          {settings.categories.map((c) => (
            <li key={c.id ?? c.title}>
              <Link href={c.link || '/events'} className="group block border-t-2 border-circus py-4 text-cream hover:border-bulb">
                <h2 className="font-display text-xl leading-tight md:text-3xl">{c.title}</h2>
                {c.subtitle && <p className="mt-1.5 text-sm leading-snug text-dust md:text-base">{c.subtitle}</p>}
              </Link>
            </li>
          ))}
        </ul>
      </Chapter>

      {next && (
        <Chapter id="next" screens={1.7} label="Next up" className="justify-end md:justify-center">
          <div className="md:max-w-[26rem] lg:max-w-lg">
            <h2 className="tracked mb-3 text-sm font-bold text-cream md:text-base">Next up</h2>
            <EventCopy event={next} big />
            <div className="mt-5 flex flex-wrap gap-3 md:mt-8">
              <Link href={`/events/${next.slug}`} className={`${button} flex-1 md:flex-none`} aria-label={`${sellsTickets(next) ? 'Tickets' : 'Details'}: ${next.title}`}>
                {sellsTickets(next) ? 'Tickets' : 'Details'} <ArrowIcon className="h-5 w-5" />
              </Link>
              <Link href="/events" className={quiet}>
                All dates
              </Link>
            </div>
          </div>
        </Chapter>
      )}

      {rest.length > 0 && (
        <div role="list" aria-label="More nights">
          {rest.map((e, i) => (
            <div role="listitem" key={e.id}>
              <Chapter id={`poster-${i + 1}`} screens={1.3} className="justify-end md:justify-center">
                {/* The whole screen is the link, so tapping the poster itself opens the night. */}
                <Link href={`/events/${e.slug}`} data-testid="event-card" className="absolute inset-0" aria-label={`${e.title}, ${sellsTickets(e) ? 'tickets' : 'details'}`} />
                <div className="pointer-events-none md:max-w-[26rem] lg:max-w-lg">
                  <EventCopy event={e} />
                  <span aria-hidden className={`${button} mt-4 w-full md:mt-8 md:w-auto`}>
                    {sellsTickets(e) ? 'Tickets' : 'Details'} <ArrowIcon className="h-5 w-5" />
                  </span>
                </div>
              </Chapter>
            </div>
          ))}
        </div>
      )}

      {residents.length > 0 && (
        <Chapter id="booth" screens={1.7} label="Residents" className="justify-end md:justify-center">
          <div className="md:max-w-sm">
            <h2 className="font-display text-4xl text-cream md:text-7xl">Residents</h2>
            <ul className="mt-3 md:mt-6">
              {residents.map((dj) => (
                <li key={dj.id}>
                  <Link href={`/djs/${dj.slug}`} className="flex min-h-11 items-center justify-between gap-4 border-t border-cream/25 py-2 text-lg text-cream hover:text-bulb md:py-3 md:text-2xl">
                    <span>{dj.name}</span>
                    {dj.genres && dj.genres.length > 0 && <span className="text-right text-sm text-dust">{dj.genres.slice(0, 2).join(', ')}</span>}
                  </Link>
                </li>
              ))}
            </ul>
            <Link href="/djs" className={`${quiet} mt-4 w-full md:w-auto`}>
              All DJs
            </Link>
          </div>
        </Chapter>
      )}

      <Chapter id="ball" screens={1.9} label="Photos" className="justify-end md:justify-center">
        <div className="md:max-w-sm">
          <h2 className="font-display text-4xl text-cream md:text-7xl">Past nights</h2>
          <Link href="/gallery" className={`${button} mt-5 w-full md:mt-8 md:w-auto`}>
            {galleries.length ? 'See the photos' : 'Gallery'} <ArrowIcon className="h-5 w-5" />
          </Link>
        </div>
      </Chapter>

      <Chapter id="crown" screens={1.2} label="Newsletter" className="items-center justify-end text-center">
        <div className="w-full max-w-md">
          {settings.newsletter.heading && <h2 className="font-display text-4xl text-cream md:text-6xl">{settings.newsletter.heading}</h2>}
          {settings.newsletter.subheading && <p className="mt-2 text-base text-cream md:text-lg">{settings.newsletter.subheading}</p>}
          <div className="paper mt-5 px-4 pb-1 pt-4">
            <NewsletterForm privacyLink={legal} />
          </div>
          <Socials links={settings.socials} className="mt-5 justify-center [&_a]:text-cream" />
        </div>
      </Chapter>
    </div>
  )
}
