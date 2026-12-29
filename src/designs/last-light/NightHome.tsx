import Link from 'next/link'

import { getGalleries, getHomepageEvents, getResidents, getSiteSettings, legalPagesOn } from '@/lib/data'
import { eventDateParts, formatEventTime } from '@/lib/format'
import { galleryCover, galleryEvent } from '@/lib/galleries'
import { srcSetOf } from '@/lib/images/sizes'
import { mediaOf } from '@/lib/media'
import { placeOf } from '@/lib/venues'
import type { Event } from '@/payload-types'
import { lineupNames, sellsTickets } from '@/components/EventStub'
import { ArrowIcon } from '@/components/Icons'
import { NewsletterForm } from '@/components/NewsletterForm'
import { Photo } from '@/components/Photo'
import { Socials } from '@/components/Socials'
import './night.css'
import { NightStage } from './NightStage'

const where = (e: Event) => {
  const { name, city } = placeOf(e)
  return name || city
}
const cta = (e: Event) => (sellsTickets(e) ? 'Get tickets' : 'See the details')

const button = 'tracked inline-flex min-h-12 items-center justify-center gap-3 bg-circus px-6 text-sm font-bold text-cream hover:bg-flare'

/**
 * The homepage as one night in Whistler: scroll from the last light on the mountain, down through the
 * village, past the queue and onto the floor, then home through the snow to first chair. Everything
 * on it is the same content as the ordinary homepage. Shown while the Last Light design is live.
 */
export async function NightHome() {
  const [settings, events, residents, galleries, legal] = await Promise.all([
    getSiteSettings(),
    getHomepageEvents(4),
    getResidents(3),
    getGalleries(),
    legalPagesOn(),
  ])
  const next = events[0]
  const acts = residents.map((dj) => ({ name: dj.name, photo: mediaOf(dj.photo)?.url ?? null }))
  const prints = galleries.flatMap((g) => {
    const cover = galleryCover(g)
    const event = galleryEvent(g)
    return cover?.url ? [{ id: g.id, cover, title: event?.title ?? g.title, slug: event?.slug, date: event ? eventDateParts(event.date) : null }] : []
  })

  return (
    <>
      <NightStage acts={acts} signs={events.length}>
        <section data-chapter="last-light" aria-label="Last light">
          <div className="night-hold flex flex-col justify-between px-5 pb-8 pt-32 text-center md:pb-14">
            <h1 className="night-name font-display text-cream">
              <span className="block md:inline">The</span> Cirque
              <span className="sr-only"> Whistler</span>
            </h1>
            <div className="mt-auto">
              {next && (
                <div className="night-card mx-auto max-w-md p-5 text-cream md:p-6">
                  <p className="tracked text-xs font-bold text-bulb">
                    Next up · {eventDateParts(next.date).weekday} {Number(eventDateParts(next.date).day)} {eventDateParts(next.date).month}
                  </p>
                  <h2 className="mt-2 text-balance font-display text-2xl leading-tight md:text-3xl">{next.title}</h2>
                  <Link href={`/events/${next.slug}`} className={`${button} mt-4 w-full`}>
                    {cta(next)} <ArrowIcon className="h-4 w-4" />
                  </Link>
                </div>
              )}
              <p className="tracked mt-5 text-xs font-bold text-cream [text-shadow:0_1px_10px_#000]">
                Scroll into the night <span aria-hidden>↓</span>
              </p>
            </div>
          </div>
        </section>

        <section data-chapter="village" aria-labelledby="night-dates">
          <h2 id="night-dates" className="sr-only">
            Upcoming
          </h2>
          {events.length ? (
            <ul className="night-street mx-auto flex max-w-6xl flex-wrap justify-center gap-8 px-5 py-20">
              {events.map((e) => {
                const d = eventDateParts(e.date)
                const img = mediaOf(e.image)
                const names = lineupNames(e)
                return (
                  <li key={e.id}>
                    <Link href={`/events/${e.slug}`} data-testid="event-card" className="night-sign group">
                      <span className="relative block h-36 overflow-hidden bg-night md:h-48">
                        {!img && <span className="halftone absolute inset-0" />}
                        {img && <Photo src={img.url} srcSet={img.srcSet} alt="" fill sizes="384px" className="object-cover contrast-110 saturate-[.85]" />}
                        <span className="absolute bottom-0 left-0 flex items-end gap-2 bg-circus px-3 pb-1.5 pt-2 text-cream">
                          <span className="font-display text-5xl leading-[0.8] md:text-6xl">{Number(d.day)}</span>
                          <span className="tracked text-xs font-bold leading-tight">
                            {d.weekday}
                            <br />
                            {d.month}
                          </span>
                        </span>
                      </span>
                      <span className="block px-4 pb-4 pt-3">
                        <h3 className="font-display text-[1.6rem] leading-[1.05] md:text-4xl">{e.title}</h3>
                        <span className="mt-2 block text-sm font-bold md:text-base">
                          {[where(e), formatEventTime(e.date)].filter(Boolean).join(' · ')}
                        </span>
                        {names.length > 0 && <span className="mt-1 line-clamp-2 block text-sm leading-snug md:text-base">{names.join(' · ')}</span>}
                        <span className="tracked mt-3 flex items-center justify-between bg-stub-ink px-3 py-3 text-xs font-bold text-cream group-hover:bg-circus">
                          {cta(e)} <ArrowIcon className="h-4 w-4" />
                        </span>
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="night-card mx-auto max-w-md p-6 text-center text-cream">New dates are coming soon. Sign up to hear first.</p>
          )}
        </section>

        <section data-chapter="doors" aria-label="Doors">
          <div className="night-hold flex items-end justify-center px-5 pb-10 md:pb-16">
            <div className="night-card w-full max-w-md p-5 text-center text-cream md:p-6">
              <h2 className="font-display text-3xl leading-tight md:text-4xl">Walk straight in</h2>
              <p className="mt-2 text-base">Your ticket is on your phone. Show it at the door.</p>
              <Link href="/events" className={`${button} mt-4 w-full`}>
                All events <ArrowIcon className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>

        <section data-chapter="peak" aria-labelledby="night-residents">
          <h2 id="night-residents" className="sr-only">
            Residents
          </h2>
          <ul className="night-acts mx-auto grid max-w-md gap-4 px-5 py-20">
            {residents.map((dj) => (
              <li key={dj.id}>
                <Link href={`/djs/${dj.slug}`} className="night-card mx-auto mb-8 flex w-[calc(100%-2.5rem)] max-w-md items-center justify-between gap-4 p-5 text-cream hover:bg-ink md:mb-14">
                  <span className="min-w-0">
                    <span className="tracked block text-xs font-bold text-bulb">Resident</span>
                    <h3 className="mt-1 font-display text-3xl leading-none">{dj.name}</h3>
                    {dj.genres && dj.genres.length > 0 && <span className="mt-2 block text-sm">{dj.genres.join(' · ')}</span>}
                  </span>
                  <ArrowIcon className="h-7 w-7 shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section data-chapter="walk-home" aria-labelledby="night-photos">
          <h2 id="night-photos" className="sr-only">
            Photos from past nights
          </h2>
          {prints.length > 0 && (
            <ul className="night-photos mx-auto flex max-w-6xl flex-wrap justify-center gap-6 px-5 py-20">
              {prints.slice(0, 5).map(({ id, cover, title, slug, date }) => (
                <li key={id}>
                  <Link href={slug ? `/events/${slug}#gallery` : '/gallery'} className="block w-60 bg-[#efe6d3] p-2.5 pb-3 text-stub-ink shadow-[0_18px_50px_rgb(0_0_0/0.65)] md:w-80">
                    <span className="relative block aspect-[4/3] overflow-hidden bg-night">
                      <Photo src={cover.url!} srcSet={srcSetOf(cover)} alt={cover.alt || ''} fill sizes="320px" className="object-cover" />
                    </span>
                    <span className="mt-2.5 block font-display text-lg leading-tight">{title}</span>
                    {date && (
                      <span className="tracked mt-1 block text-xs text-sepia">
                        {Number(date.day)} {date.month} {date.year}
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section data-chapter="first-chair" aria-labelledby="night-signup">
          <div className="night-hold flex items-end justify-center px-5 pb-10 md:pb-16">
            <div className="paper w-full max-w-md p-5 text-center shadow-[0_20px_60px_rgb(40_20_30/0.45)] md:p-7">
              <h2 id="night-signup" className="font-display text-3xl leading-tight text-circus md:text-4xl">
                {settings.newsletter.heading || 'Hear first'}
              </h2>
              {settings.newsletter.subheading && <p className="mt-1 text-base">{settings.newsletter.subheading}</p>}
              <div className="mt-4">
                <NewsletterForm privacyLink={legal} />
              </div>
              <Socials links={settings.socials} className="mt-1 justify-center" />
            </div>
          </div>
        </section>
      </NightStage>

      {settings.categories.length > 0 && (
        <nav aria-label="What we put on" className="relative z-10 border-t-[3px] border-oxblood bg-ink">
          <ul className="mx-auto grid max-w-6xl grid-cols-2 lg:grid-cols-4">
            {settings.categories.map((c) => (
              <li key={c.id ?? c.title} className="border-b border-cream/15 odd:border-r lg:border-b-0 lg:border-r lg:last:border-r-0">
                <Link href={c.link || '/events'} className="flex h-full flex-col justify-between gap-3 p-5 text-cream hover:bg-burgundy md:p-7">
                  <span>
                    <span className="block font-display text-xl leading-tight md:text-2xl">{c.title}</span>
                    {c.subtitle && <span className="mt-1 block text-sm text-dust">{c.subtitle}</span>}
                  </span>
                  <ArrowIcon className="h-5 w-5 text-ember" />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </>
  )
}
