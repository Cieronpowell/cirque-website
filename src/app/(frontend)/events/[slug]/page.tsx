import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { ArrowIcon } from '@/components/Icons'
import { GalleryPhotos } from '@/components/GalleryPhotos'
import { Lineup } from '@/components/Lineup'
import { PageHero } from '@/components/PageHero'
import { RichText } from '@/components/RichText'
import { TicketPicker } from '@/components/tickets/TicketPicker'
import { VenueDetails } from '@/components/VenueDetails'
import { getClient, getEventBySlug, getEventGallery } from '@/lib/data'
import { cardFormConfig } from '@/lib/ticketing/env'
import { toCents } from '@/lib/ticketing/money'
import { eventTiers, getTicketingSettings } from '@/lib/ticketing/service'
import { formatEventDateTime } from '@/lib/format'
import { mediaOf } from '@/lib/media'
import { locationOf, venueOf } from '@/lib/venues'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props) {
  const event = await getEventBySlug((await params).slug)
  return event ? { title: event.title, description: event.summary ?? undefined } : {}
}

export default async function EventPage({ params }: Props) {
  const event = await getEventBySlug((await params).slug)
  if (!event) notFound()
  const img = mediaOf(event.image)
  const venue = venueOf(event.venue)
  const payload = await getClient()
  const [tiers, gallery] = await Promise.all([eventTiers(payload, event), getEventGallery(event.id)])
  const settings = tiers.length ? await getTicketingSettings(payload) : null

  return (
    <>
      <PageHero title={event.title} intro={`${formatEventDateTime(event.date)} · ${locationOf(event)}`} />
      <article className="paper px-6 pb-20 pt-16">
        <div className="mx-auto grid max-w-5xl gap-10 md:grid-cols-[1.3fr_1fr]">
          <div>
            {event.summary && <p className="mb-6 text-xl">{event.summary}</p>}
            <RichText data={event.description} />
            <Lineup djs={event.djs} others={event.lineup} />
          </div>
          <aside className="space-y-6">
            {img && (
              <div className="relative aspect-[4/5] overflow-hidden rounded-lg">
                <Image src={img.url} alt={img.alt} fill sizes="(min-width: 768px) 40vw, 100vw" className="object-cover" />
              </div>
            )}
            {venue && <VenueDetails venue={venue} />}
            {settings ? (
              <TicketPicker
                eventId={String(event.id)}
                tiers={tiers.map((t) => ({
                  id: String(t.id),
                  name: t.name,
                  description: t.description,
                  price: toCents(t.price),
                  remaining: t.remaining,
                  state: t.state,
                }))}
                cardForm={cardFormConfig()}
                bookingFeePerTicket={settings.bookingFeePerTicket}
                gstEnabled={settings.gstEnabled}
                gstRate={settings.gstRate}
                maxPerOrder={settings.maxTicketsPerOrder}
                refundPolicy={settings.refundPolicy}
              />
            ) : event.ticketUrl && (
              <a
                href={event.ticketUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="tracked flex items-center justify-center gap-2 rounded-sm bg-circus px-6 py-4 font-bold text-cream hover:bg-ember"
              >
                Get tickets <ArrowIcon className="h-5 w-5" />
              </a>
            )}
            <Link href="/events" className="tracked block text-center text-xs text-sepia underline">
              All events
            </Link>
          </aside>
        </div>
      </article>
      {gallery && (
        <section id="gallery" aria-labelledby="gallery-heading" className="scroll-mt-24 bg-ink px-6 py-16">
          <div className="mx-auto max-w-6xl">
            <h2 id="gallery-heading" className="mb-8 text-center font-display text-4xl text-cream">
              Photos
            </h2>
            <GalleryPhotos photos={gallery.photos} title={event.title} />
            {gallery.photographer && (
              <p className="tracked mt-6 text-center text-xs text-cream/60">Photos by {gallery.photographer}</p>
            )}
          </div>
        </section>
      )}
    </>
  )
}
