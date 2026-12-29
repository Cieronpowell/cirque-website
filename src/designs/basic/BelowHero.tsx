import Link from '@/components/SiteLink'

import { EventStub } from '@/components/EventStub'
import { ArrowIcon, DiscoIcon, StarIcon } from '@/components/Icons'
import { NewsletterForm } from '@/components/NewsletterForm'
import { Photo } from '@/components/Photo'
import { Socials } from '@/components/Socials'
import { Ticker } from '@/components/Ticker'
import { getResidents, legalPagesOn, type getHomepageEvents, type getSiteSettings } from '@/lib/data'
import { mediaOf } from '@/lib/media'
import { tickerItems } from '@/lib/ticker'

type Props = { settings: Awaited<ReturnType<typeof getSiteSettings>>; events: Awaited<ReturnType<typeof getHomepageEvents>> }

/** The homepage under its top: news, upcoming nights, the newsletter and residents. */
export async function BelowHero({ settings, events }: Props) {
  const [residents, legal] = await Promise.all([getResidents(3), legalPagesOn()])
  return (
    <>
      <Ticker items={tickerItems(events)} label="News from the Cirque" />

      {/* UPCOMING + NEWSLETTER on aged paper */}
      <section className="paper px-5 pb-14 pt-10 md:px-6 md:pb-20 md:pt-16">
        <div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-[1fr_300px]">
          <div className="min-w-0">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 md:mb-7">
              <h2 className="rough font-display text-4xl text-circus md:text-6xl">Upcoming</h2>
              <Link
                href="/events"
                className="tracked inline-flex shrink-0 items-center gap-2 whitespace-nowrap border-2 border-circus px-2 py-2 text-xs font-bold text-circus hover:bg-circus hover:text-cream md:px-5 md:py-3"
              >
                All events <ArrowIcon className="h-4 w-4" />
              </Link>
            </div>
            {events.length ? (
              <div className="grid gap-3 md:gap-4">
                {events.map((e) => (
                  <EventStub key={e.id} event={e} />
                ))}
              </div>
            ) : (
              <p className="border-2 border-dashed border-sepia/40 p-8 text-center text-sepia">
                New dates are coming soon. Sign up to hear first.
              </p>
            )}
          </div>

          <aside className="flex flex-col items-center border-sepia/30 text-center lg:border-l lg:pl-10">
            <StarIcon aria-hidden className="animate-twinkle h-10 w-10 text-circus" />
            {settings.newsletter.heading && <h2 className="tracked mt-4 text-xl font-bold">{settings.newsletter.heading}</h2>}
            {settings.newsletter.subheading && <p className="tracked mt-1 text-xs">{settings.newsletter.subheading}</p>}
            <div className="mt-6 w-full">
              <NewsletterForm privacyLink={legal} />
            </div>
            <Socials links={settings.socials} className="mt-4" />
          </aside>
        </div>
      </section>

      {/* RESIDENTS */}
      {residents.length > 0 && (
        <section className="px-5 py-14 md:px-6 md:py-20">
          <div className="mx-auto max-w-6xl">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="tracked text-xs font-bold text-ember">DJs</p>
                <h2 className="rough mt-1 font-display text-4xl text-cream md:text-5xl">Residents</h2>
              </div>
              <Link href="/djs" className="tracked border border-cream/35 px-4 py-2.5 text-xs font-bold hover:border-ember">
                All DJs →
              </Link>
            </div>
            <ul className="-mx-5 mt-8 flex snap-x gap-4 overflow-x-auto px-5 pb-4 md:mx-0 md:grid md:grid-cols-3 md:gap-10 md:overflow-visible md:px-0">
              {residents.map((dj, i) => {
                const img = mediaOf(dj.photo)
                return (
                  <li key={dj.id} className="w-52 shrink-0 snap-start md:w-auto">
                    <Link
                      href={`/djs/${dj.slug}`}
                      className={`block bg-cream p-2.5 text-stub-ink shadow-xl transition-transform hover:rotate-0 ${['-rotate-[1.5deg]', 'rotate-1', '-rotate-[0.6deg]'][i % 3]}`}
                    >
                      <span className="halftone relative flex aspect-square items-center justify-center">
                        {img ? (
                          <Photo src={img.url} srcSet={img.srcSet} alt={img.alt || dj.name} fill sizes="(min-width: 768px) 33vw, 208px" className="object-cover" />
                        ) : (
                          <DiscoIcon className="h-16 w-16 text-stub-ink/50" />
                        )}
                      </span>
                      <span className="mt-3 block text-center font-display text-xl md:text-2xl">{dj.name}</span>
                      {dj.genres && dj.genres.length > 0 && (
                        <span className="tracked mb-1 mt-1 block text-center text-xs font-bold text-circus">
                          {dj.genres.join(' · ')}
                        </span>
                      )}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        </section>
      )}
    </>
  )
}
