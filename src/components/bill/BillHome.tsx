import { Anton } from 'next/font/google'
import Link from 'next/link'

import { NewsletterForm } from '@/components/NewsletterForm'
import { Socials } from '@/components/Socials'
import { buildPosters, posterTitle } from '@/lib/bill/posters'
import { getHomepageEvents, getResidents, getSiteSettings, getUpcomingEvents, legalPagesOn } from '@/lib/data'
import { eventDateParts } from '@/lib/format'
import { placeOf } from '@/lib/venues'
import { BurnStage } from './BurnStage'
import { Stretched, StretchList } from './StretchList'

const anton = Anton({ weight: '400', subsets: ['latin'], variable: '--font-giant', display: 'swap' })
const FONTS = { giant: '--font-giant', ornate: '--font-rye', small: '--font-josefin' }

/** The homepage as a wall of posters (feature flag `livingPoster`). */
export async function BillHome() {
  const [settings, posterEvents, upcoming, residents, legal] = await Promise.all([
    getSiteSettings(),
    getHomepageEvents(3),
    getUpcomingEvents({ limit: 6 }),
    getResidents(5),
    legalPagesOn(),
  ])

  return (
    <div data-bill className={anton.variable}>
      <h1 className="sr-only">The Cirque Whistler</h1>
      <BurnStage posters={buildPosters(posterEvents)} fonts={FONTS} />

      <section aria-labelledby="nights" className="relative bg-ink pt-14 md:pt-24">
        <div className="flex items-end justify-between px-3.5 pb-5 md:px-[3.5vw] md:pb-8">
          <h2 id="nights" className="font-display text-4xl text-cream md:text-6xl">
            What’s on
          </h2>
          <Link href="/events" className="py-2 text-sm font-bold uppercase tracking-[0.16em] text-cream underline underline-offset-4">
            All events
          </Link>
        </div>
        {upcoming.length > 0 ? (
          <StretchList
            rows={upcoming.map((e) => {
              const d = eventDateParts(e.date)
              const { name, city } = placeOf(e)
              return { key: String(e.id), href: `/events/${e.slug}`, text: posterTitle(e.title), left: `${d.weekday} ${d.day} ${d.month}`, right: name || city }
            })}
          />
        ) : (
          <p className="px-3.5 pb-14 text-lg text-cream md:px-[3.5vw]">New dates are coming soon. Sign up to hear first.</p>
        )}
      </section>

      {residents.length > 0 && (
        <section aria-labelledby="residents" className="relative bg-oxblood pt-14 md:pt-24">
          <div className="flex items-end justify-between px-3.5 pb-5 md:px-[3.5vw] md:pb-8">
            <h2 id="residents" className="font-display text-4xl text-cream md:text-6xl">
              Residents
            </h2>
            <Link href="/djs" className="py-2 text-sm font-bold uppercase tracking-[0.16em] text-cream underline underline-offset-4">
              All DJs
            </Link>
          </div>
          <StretchList
            tone="red"
            rows={residents.map((dj) => ({ key: String(dj.id), href: `/djs/${dj.slug}`, text: dj.name, left: dj.genres?.[0] ?? '', right: dj.genres?.[1] ?? '' }))}
          />
        </section>
      )}

      <section id="mailing-list" aria-label="Mailing list" className="paper relative scroll-mt-16 px-3.5 py-14 md:px-[3.5vw] md:py-24">
        <h2 className="text-circus">
          <Stretched text={settings.newsletter.heading || 'Mailing list'} className="h-[30vw] max-h-72" />
        </h2>
        <div className="mt-8 grid items-center gap-8 md:grid-cols-[1fr_minmax(0,28rem)]">
          <div>
            {settings.newsletter.subheading && <p className="text-lg md:text-2xl">{settings.newsletter.subheading}</p>}
            <Socials links={settings.socials} className="mt-4" />
          </div>
          <NewsletterForm privacyLink={legal} />
        </div>
      </section>
    </div>
  )
}
