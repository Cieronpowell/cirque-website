import Link from '@/components/SiteLink'
import { notFound } from 'next/navigation'

import { EventStub } from '@/components/EventStub'
import { PageHero } from '@/components/PageHero'
import { VenueDetails } from '@/components/VenueDetails'
import { getEventsAtVenue, getVenueBySlug, linkPreviewsOn } from '@/lib/data'
import { pagePreview } from '@/lib/linkPreview'
import { mediaOf } from '@/lib/media'
import { Photo } from '@/components/Photo'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props) {
  const venue = await getVenueBySlug((await params).slug)
  if (!venue) return { title: 'Page not found' }
  const page = { title: venue.name, description: `Events by the Cirque at ${venue.name}.` }
  return { ...page, ...((await linkPreviewsOn()) && pagePreview({ ...page, path: `/venues/${venue.slug}`, image: venue.photo })) }
}

export default async function VenuePage({ params }: Props) {
  const venue = await getVenueBySlug((await params).slug)
  if (!venue) notFound()
  const img = mediaOf(venue.photo)
  const { upcoming, past } = await getEventsAtVenue(venue.id)

  return (
    <>
      <PageHero title={venue.name} kicker="Venue" intro={venue.city || null} />
      <article className="relative z-10 bg-ink px-4 pb-20 pt-10 md:px-6 md:pt-16">
        <div className="mx-auto grid max-w-5xl gap-10 md:grid-cols-[1fr_1.4fr] md:gap-14">
          <div className="space-y-6">
            {img && (
              <div className="relative aspect-[4/3] -rotate-1 overflow-hidden border-8 border-cream shadow-2xl">
                <Photo src={img.url} srcSet={img.srcSet} alt={img.alt || venue.name} fill sizes="(min-width: 768px) 40vw, 100vw" className="object-cover" priority />
              </div>
            )}
            <VenueDetails venue={venue} linkName={false} />
          </div>
          <div className="min-w-0">
            <h2 className="rough mb-5 font-display text-3xl text-cream md:text-4xl">Coming up</h2>
            {upcoming.length ? (
              <div className="grid gap-3 md:gap-4">
                {upcoming.map((e) => (
                  <EventStub key={e.id} event={e} />
                ))}
              </div>
            ) : (
              <p className="text-dust">Nothing announced here yet. Check back soon.</p>
            )}
          </div>
        </div>

        {past.length > 0 && (
          <section aria-labelledby="past-heading" className="mx-auto mt-16 max-w-5xl">
            <h2 id="past-heading" className="rough mb-5 font-display text-3xl text-dust md:text-4xl">Previous events</h2>
            <div className="grid gap-3 md:grid-cols-2 md:gap-4">
              {past.map((e) => (
                <EventStub key={e.id} event={e} past />
              ))}
            </div>
          </section>
        )}

        <div className="mx-auto mt-10 max-w-5xl">
          <Link href="/events" className="tracked text-xs text-dust underline">
            All events
          </Link>
        </div>
      </article>
    </>
  )
}
