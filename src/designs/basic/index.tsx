import Link from 'next/link'

import { EventStub } from '@/components/EventStub'
import { ArrowIcon, DiscoIcon, StarIcon } from '@/components/Icons'
import { MarqueeSign } from '@/components/MarqueeSign'
import { NewsletterForm } from '@/components/NewsletterForm'
import { Socials } from '@/components/Socials'
import { Starburst } from '@/components/Starburst'
import { Ticker } from '@/components/Ticker'
import { getHomepageEvents, getResidents, getSiteSettings, legalPagesOn } from '@/lib/data'
import { tickerItems } from '@/lib/ticker'
import { mediaOf } from '@/lib/media'
import { Photo } from '@/components/Photo'
import type { Design } from '../types'

const curtainClip = {
  left: 'polygon(0 0, 100% 0, 60% 100%, 0 100%)',
  right: 'polygon(0 0, 100% 0, 100% 100%, 40% 100%)',
}

/** The basic site's homepage. It is also what anyone whose device asks for less motion sees, whichever design is live. */
async function Home() {
  const [settings, events, residents, legal] = await Promise.all([
    getSiteSettings(),
    getHomepageEvents(3),
    getResidents(3),
    legalPagesOn(),
  ])
  const hero = mediaOf(settings.heroImage)

  return (
    <>
      {/* HERO: curtains, swinging spotlights and the bulb-lit sign */}
      <section className="relative overflow-hidden bg-[radial-gradient(ellipse_at_50%_34%,#4a1013_0%,#22090b_42%,#0d0909_78%)] pb-12 pt-24 md:pb-24 md:pt-40">
        {hero && (
          <Photo src={hero.url} srcSet={hero.srcSet} alt="" fill sizes="100vw" priority className="object-cover opacity-30 mix-blend-luminosity" />
        )}
        <div aria-hidden className="curtain animate-sway absolute left-0 top-0 h-full w-12 opacity-85 md:h-[760px] md:w-36" style={{ clipPath: curtainClip.left }} />
        <div aria-hidden className="curtain animate-sway absolute right-0 top-0 h-full w-12 opacity-85 [animation-delay:-3s] md:h-[760px] md:w-36" style={{ clipPath: curtainClip.right }} />
        <div aria-hidden className="animate-swing absolute -top-5 left-[30%] h-[780px] w-20 blur-[14px] md:left-[34%] md:w-36" style={{ background: 'linear-gradient(180deg, rgb(200 40 40 / 0.4), transparent)' }} />
        <div aria-hidden className="animate-swing absolute -top-5 right-[34%] hidden h-[780px] w-36 blur-[14px] [animation-delay:-3s] md:block" style={{ background: 'linear-gradient(180deg, rgb(200 40 40 / 0.4), transparent)' }} />
        <Starburst className="absolute left-[7%] top-44 hidden h-24 w-24 text-circus opacity-75 md:block" />
        <StarIcon aria-hidden className="animate-twinkle absolute left-16 top-24 hidden h-7 w-7 text-cream md:block" />
        <StarIcon aria-hidden className="animate-twinkle absolute right-16 top-24 hidden h-7 w-7 text-cream [animation-delay:-1.2s] md:block" />

        <div className="relative z-10 mx-auto max-w-6xl px-8 md:px-6">
          <MarqueeSign className="mx-auto max-w-3xl px-4 pb-5 pt-6 md:px-10 md:pb-7 md:pt-8">
            <p className="tracked text-xs text-dust md:text-sm">Whistler, BC</p>
            <h1 className="mt-1 md:mt-2">
              <span className="rough block font-display text-6xl leading-none text-cream [text-shadow:0_5px_0_#4a1013] sm:text-8xl md:text-[150px]">
                <span className="block text-3xl sm:text-5xl md:text-7xl">The</span> Cirque
              </span>
            </h1>
            <p className="tracked mt-3 text-xs text-dust md:mt-8 md:text-sm">Club nights · Guest DJs · Summer series</p>
          </MarqueeSign>

          {settings.categories.length > 0 && (
            <ul className="mt-12 grid grid-cols-2 gap-3 md:mt-20 md:gap-7 lg:grid-cols-4">
              {settings.categories.map((c) => (
                <li key={c.id ?? c.title}>
                  <Link
                    href={c.link || '/events'}
                    className="stub group flex h-full flex-col items-center border border-cream/50 bg-ink/80 px-3 py-5 text-center text-cream transition-transform duration-200 hover:-translate-y-1.5 hover:-rotate-2 hover:bg-oxblood/60 md:min-h-72 md:px-5 md:py-9"
                  >
                    <span className="tracked text-xs font-bold text-ember">Admit one</span>
                    <h2 className="tracked mt-2 text-sm font-bold md:mt-5 md:text-xl">{c.title}</h2>
                    {c.subtitle && <p className="mt-1 text-xs text-dust md:tracked md:mt-3">{c.subtitle}</p>}
                    <span className="mt-auto hidden w-full border-t border-dashed border-cream/40 pt-4 md:block">
                      <ArrowIcon className="mx-auto h-5 w-5 transition-transform group-hover:translate-x-1" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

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

export default { Home } satisfies Design
