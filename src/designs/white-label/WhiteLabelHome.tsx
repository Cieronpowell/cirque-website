import { Archivo } from 'next/font/google'
import Link from 'next/link'
import type { CSSProperties, ReactNode } from 'react'

import { ArrowIcon } from '@/components/Icons'
import { NewsletterForm } from '@/components/NewsletterForm'
import { Photo } from '@/components/Photo'
import { Socials } from '@/components/Socials'
import {
  getGalleries,
  getHomepageEvents,
  getResidents,
  getSiteSettings,
  getUpcomingEvents,
  legalPagesOn,
} from '@/lib/data'
import { galleryPhotos } from '@/lib/galleries'
import { mediaOf } from '@/lib/media'
import { chaptersFor, type Kind } from './chapters'
import { nights, PRESENTS, type Night } from './night'
import { Record, RewindButton } from './Record'
import './white-label.css'

const archivo = Archivo({
  subsets: ['latin'],
  axes: ['wdth'],
  variable: '--font-archivo',
  display: 'swap',
})

/** Screens of scrolling each part gets: the longer, the more the camera rests there. */
const SCREENS: { [K in Kind]: number } = {
  label: 1.35,
  groove: 1.9,
  event: 1.6,
  hush: 1.5,
  drop: 2,
  names: 1.7,
  residents: 1.7,
  photos: 1.7,
  close: 1.2,
}
const PHOTOS = 14

function NightLink({ night, main = false }: { night: Night; main?: boolean }) {
  return (
    <Link
      href={night.href}
      className={`wl-button ${main ? 'wl-button-main' : ''}`}
      aria-label={night.action === 'All events' ? undefined : `${night.action}: ${night.title}`}
    >
      {night.action} <ArrowIcon className="h-4 w-4" />
    </Link>
  )
}

/** The homepage as a record: down through the label and along the groove, with a rewind at the end. */
export async function WhiteLabelHome() {
  const [settings, featured, upcoming, residents, galleries, legal] = await Promise.all([
    getSiteSettings(),
    getHomepageEvents(3),
    getUpcomingEvents(),
    getResidents(3),
    getGalleries(),
    legalPagesOn(),
  ])
  const list = nights(featured, upcoming)
  const chapters = chaptersFor(
    list,
    residents.map((dj) => dj.name),
  )
  // A few from each night, so it isn't one party fourteen times.
  const albums = galleries.map((g) =>
    galleryPhotos(g.photos).flatMap((p) => {
      const m = mediaOf(p.image)
      return m ? [m.srcSet?.split(', ')[0]?.split(' ')[0] || m.url] : []
    }),
  )
  const photos = Array.from({ length: PHOTOS }, (_, n) => albums.flatMap((a) => a[n] ?? []))
    .flat()
    .slice(0, PHOTOS)
  const next = list[0]?.night

  const parts: { [K in Kind]: (night: Night) => ReactNode } = {
    label: () => (
      <>
        <h1 className="wl-title">The Cirque</h1>
        <p className="wl-line">Music and events in Whistler, BC</p>
        <div className="wl-buttons">
          {next && (
            <Link href={next.href} className="wl-button wl-button-main">
              Next event
            </Link>
          )}
          <Link href="/events" className="wl-button shrink-0 grow-0">
            All events
          </Link>
        </div>
        <p className="wl-hint">Scroll to drop the needle. Drag sideways to scratch.</p>
      </>
    ),
    groove: () => (
      <>
        <h2 className="wl-heading">Underground</h2>
        <ul className="wl-kinds">
          {settings.categories.map((c) => (
            <li key={c.id ?? c.title}>
              <Link href={c.link || '/events'}>
                <h3>{c.title}</h3>
                {c.subtitle && <p>{c.subtitle}</p>}
              </Link>
            </li>
          ))}
        </ul>
      </>
    ),
    event: (night) => (
      <>
        <h2 className="wl-heading wl-name">{night.title}</h2>
        <p className="wl-line">
          {night.when}, {night.place}
        </p>
        {night.lineup.length > 0 && <p className="wl-names">{night.lineup.join(', ')}</p>}
        <div className="wl-buttons">
          <NightLink night={night} main />
        </div>
      </>
    ),
    hush: () => <p className="wl-heading">{PRESENTS}</p>,
    drop: (night) => (
      <>
        <h2 className="wl-heading wl-pressed">{night.title}</h2>
        <p className="wl-when">{night.when}</p>
        <p className="wl-line">{night.place}</p>
        <div className="wl-buttons">
          <NightLink night={night} main />
        </div>
      </>
    ),
    names: (night) => (
      <>
        <h3 className="wl-heading wl-pressed">Lineup</h3>
        <ul className="wl-line wl-pressed">
          {night.lineup.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
        <p className="wl-when">{night.title}</p>
        <p className="wl-line">
          {night.when}, {night.place}
        </p>
      </>
    ),
    residents: () => (
      <>
        <h2 className="wl-heading">Residents</h2>
        <ul className="wl-residents">
          {residents.map((dj) => {
            const img = mediaOf(dj.photo)
            return (
              <li key={dj.id}>
                <Link href={`/djs/${dj.slug}`}>
                  <span className="wl-face">
                    {img && (
                      <Photo
                        src={img.url}
                        srcSet={img.srcSet}
                        alt=""
                        fill
                        sizes="56px"
                        className="object-cover"
                      />
                    )}
                  </span>
                  <span className="wl-dj">{dj.name}</span>
                  {dj.genres && dj.genres.length > 0 && (
                    <span className="wl-genres">{dj.genres.slice(0, 2).join(', ')}</span>
                  )}
                </Link>
              </li>
            )
          })}
        </ul>
        <div className="wl-buttons">
          <Link href="/djs" className="wl-button">
            All DJs
          </Link>
        </div>
      </>
    ),
    photos: () => (
      <>
        <h2 className="wl-heading">Past nights</h2>
        <div className="wl-buttons">
          <Link href="/gallery" className="wl-button wl-button-main">
            {galleries.length ? 'See the photos' : 'Gallery'} <ArrowIcon className="h-4 w-4" />
          </Link>
        </div>
      </>
    ),
    close: () => (
      <>
        {settings.newsletter.heading && (
          <h2 className="wl-heading">{settings.newsletter.heading}</h2>
        )}
        {settings.newsletter.subheading && (
          <p className="wl-line">{settings.newsletter.subheading}</p>
        )}
        <div className="paper mt-4 px-4 pb-1 pt-4">
          <NewsletterForm privacyLink={legal} />
        </div>
        <div className="wl-end">
          <Socials links={settings.socials} className="[&_a]:text-cream" />
          <RewindButton />
        </div>
      </>
    ),
  }

  return (
    <div className={`wl ${archivo.variable}`}>
      <Record pressing={{ chapters, photos }}>
        {chapters.map(({ kind, night }, i) => (
          <section
            key={i}
            data-wl-chapter={kind}
            className="wl-chapter"
            style={{ '--screens': SCREENS[kind] } as CSSProperties}
          >
            <div className="wl-pin">
              <div className="wl-words">{parts[kind](night!)}</div>
            </div>
          </section>
        ))}
      </Record>
    </div>
  )
}
