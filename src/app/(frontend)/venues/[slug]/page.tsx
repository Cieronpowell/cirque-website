import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { EventCard } from '@/components/EventCard'
import { PageHero } from '@/components/PageHero'
import { VenueDetails } from '@/components/VenueDetails'
import { getEventsAtVenue, getVenueBySlug } from '@/lib/data'
import { mediaOf } from '@/lib/media'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props) {
  const venue = await getVenueBySlug((await params).slug)
  return venue ? { title: venue.name, description: `Cirque events at ${venue.name}.` } : {}
}

export default async function VenuePage({ params }: Props) {
  const venue = await getVenueBySlug((await params).slug)
  if (!venue) notFound()
  const img = mediaOf(venue.photo)
  const { upcoming, past } = await getEventsAtVenue(venue.id)

  return (
    <>
      <PageHero title={venue.name} intro={venue.city || null} />
      <article className="paper px-6 pb-20 pt-16">
        <div className="mx-auto grid max-w-5xl gap-10 md:grid-cols-[1fr_1.3fr]">
          <div className="space-y-6">
            {img && (
              <div className="relative aspect-[4/3] overflow-hidden rounded-lg ring-4 ring-circus/80">
                <Image src={img.url} alt={img.alt || venue.name} fill sizes="(min-width: 768px) 40vw, 100vw" className="object-cover" priority />
              </div>
            )}
            <VenueDetails venue={venue} linkName={false} />
          </div>
          <div>
            <h2 className="mb-5 font-display text-3xl text-circus">Coming up</h2>
            {upcoming.length ? (
              <div className="grid gap-5 sm:grid-cols-2">
                {upcoming.map((e) => (
                  <EventCard key={e.id} event={e} />
                ))}
              </div>
            ) : (
              <p className="text-sepia">Nothing announced here yet. Check back soon.</p>
            )}
          </div>
        </div>

        {past.length > 0 && (
          <section aria-labelledby="past-heading" className="mx-auto mt-16 max-w-5xl">
            <h2 id="past-heading" className="mb-5 font-display text-3xl text-sepia">Previous events</h2>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {past.map((e) => (
                <EventCard key={e.id} event={e} />
              ))}
            </div>
          </section>
        )}

        <div className="mx-auto mt-10 max-w-5xl">
          <Link href="/events" className="tracked text-xs text-sepia underline">
            All events
          </Link>
        </div>
      </article>
    </>
  )
}
