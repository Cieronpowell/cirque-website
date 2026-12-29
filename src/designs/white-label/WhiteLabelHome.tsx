import { Archivo } from 'next/font/google'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { EventStub } from '@/components/EventStub'
import { ArrowIcon } from '@/components/Icons'
import { NewsletterForm } from '@/components/NewsletterForm'
import { Socials } from '@/components/Socials'
import { getHomepageEvents, getSiteSettings, getUpcomingEvents, legalPagesOn } from '@/lib/data'
import { nightFrom } from './night'
import { Record, RewindButton } from './Record'
import './white-label.css'

const archivo = Archivo({ subsets: ['latin'], axes: ['wdth'], variable: '--font-archivo', display: 'swap' })

/** One stop on the way through the record, pinned while the camera rests there. `quiet` ones leave the picture to do the talking. */
function Chapter({ screens, quiet = false, children }: { screens: number; quiet?: boolean; children: ReactNode }) {
  return (
    <section data-wl-chapter className={`wl-chapter ${quiet ? 'wl-quiet' : ''}`} style={{ '--screens': screens } as React.CSSProperties}>
      <div className="wl-pin">
        <div className="wl-words">{children}</div>
      </div>
    </section>
  )
}

/** The homepage as a record: down through the label, along the groove, and a rewind at the end. */
export async function WhiteLabelHome() {
  const [upcoming, others, settings, legal] = await Promise.all([
    getUpcomingEvents({ limit: 50 }),
    getHomepageEvents(4),
    getSiteSettings(),
    legalPagesOn(),
  ])
  const night = nightFrom(upcoming)
  const more = others.filter((e) => `/events/${e.slug}` !== night.href).slice(0, 3)
  const tickets = (
    <Link href={night.href} className="wl-button wl-button-main">
      Tickets <ArrowIcon className="h-4 w-4" />
    </Link>
  )

  return (
    <div className={`wl ${archivo.variable}`}>
      <Record night={night}>
        <Chapter screens={1.35}>
          <p className="wl-small">{night.presents}</p>
          <h1 className="wl-title">{night.name}</h1>
          <p className="wl-line">
            {night.when}
            <br />
            {night.venue}, {night.city}
          </p>
          <div className="wl-buttons">{tickets}</div>
          <p className="wl-hint">Scroll to drop the needle. Drag sideways to scratch.</p>
        </Chapter>
        <Chapter screens={2}>
          <h2 className="wl-heading">Underground</h2>
          <p className="wl-line">You’re inside the groove. The walls are cut with a garage beat, and the needle rides every bump.</p>
        </Chapter>
        <Chapter screens={1.7} quiet>
          <h2 className="wl-heading wl-pressed">{night.name}</h2>
          <p className="wl-line">UK garage at {night.venue}</p>
        </Chapter>
        <Chapter screens={1.7} quiet>
          <h2 className="wl-heading wl-pressed">{night.when}</h2>
          <p className="wl-line wl-live">{night.when}</p>
        </Chapter>
        <Chapter screens={1.7} quiet>
          <h2 className="wl-heading wl-pressed">{night.venue}</h2>
          <p className="wl-line">{night.city}</p>
        </Chapter>
        <Chapter screens={1.8}>
          <h2 className="wl-heading">Deeper</h2>
          <p className="wl-line">The lineup is pressed in further down.</p>
        </Chapter>
        <Chapter screens={1.8} quiet>
          <h2 className="wl-pressed wl-heading">Lineup</h2>
          <ul className="wl-line wl-lineup">
            {night.lineup.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        </Chapter>
        <Chapter screens={1.35}>
          <h2 className="wl-heading">
            {night.day} {night.month}
          </h2>
          <p className="wl-line">
            {night.name} at {night.venue}
          </p>
          <div className="wl-buttons">
            {tickets}
            <RewindButton />
          </div>
        </Chapter>
      </Record>

      <section className="wl-after">
        <div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-[1fr_300px]">
          <div className="min-w-0">
            <div className="mb-6 flex items-center justify-between gap-4">
              <h2 className="wl-heading">Also coming up</h2>
              <Link href="/events" className="wl-button shrink-0">
                All events
              </Link>
            </div>
            {more.length ? (
              <div className="grid gap-3 md:gap-4">
                {more.map((e) => (
                  <EventStub key={e.id} event={e} />
                ))}
              </div>
            ) : (
              <p>New dates are coming soon.</p>
            )}
          </div>
          <aside>
            {settings.newsletter.heading && <h2 className="wl-heading">{settings.newsletter.heading}</h2>}
            {settings.newsletter.subheading && <p className="mt-2">{settings.newsletter.subheading}</p>}
            <div className="mt-6">
              <NewsletterForm privacyLink={legal} />
            </div>
            <Socials links={settings.socials} className="mt-4" />
          </aside>
        </div>
      </section>
    </div>
  )
}
