import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { ArrowIcon } from '@/components/Icons'
import { EventBuyBar } from '@/components/EventBuyBar'
import { GalleryPhotos } from '@/components/GalleryPhotos'
import { Lineup } from '@/components/Lineup'
import { PageHero } from '@/components/PageHero'
import { RichText } from '@/components/RichText'
import { TicketPicker } from '@/components/tickets/TicketPicker'
import { getClient, getEventBySlug, getEventGallery } from '@/lib/data'
import { cardFormConfig } from '@/lib/ticketing/env'
import { toCents } from '@/lib/ticketing/money'
import { eventTiers, getTicketingSettings } from '@/lib/ticketing/service'
import { categoryLabel, eventDateParts, eventLocation, formatEventDateTime } from '@/lib/format'
import { currentTier, isPastEvent } from '@/lib/eventDisplay'
import { mediaOf } from '@/lib/media'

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
  const payload = await getClient()
  const [tiers, gallery] = await Promise.all([eventTiers(payload, event), getEventGallery(event.id)])
  const settings = tiers.length ? await getTicketingSettings(payload) : null
  const hasDescription = Boolean(event.description?.root?.children?.length)

  const past = isPastEvent(event.date)
  const tier = past ? null : currentTier(tiers)
  const venue = typeof event.venue === 'string' ? event.venue : null
  const where = eventLocation(venue, event.city)
  const { weekday, month, day } = eventDateParts(event.date)
  const showBar = !past && (tier !== null || !!event.ticketUrl)

  return (
    <>
      <PageHero
        title={event.title}
        kicker={[categoryLabel(event.category), venue || event.city].filter(Boolean).join(' · ')}
        intro={event.summary ?? undefined}
      />
      <article className={`relative z-10 bg-ink px-4 pt-10 md:px-6 md:pb-24 ${showBar ? 'pb-28' : 'pb-16'}`}>
        <div className="mx-auto flex max-w-5xl flex-col gap-8 md:grid md:grid-cols-[1.3fr_1fr] md:gap-12">
          <div className="contents md:block md:space-y-10">
            <dl
              data-testid="event-info"
              className="stub order-2 grid grid-cols-[78px_minmax(0,1fr)] bg-cream text-[#1c0f0d] md:grid-cols-[96px_minmax(0,1fr)]"
            >
              <div className="flex flex-col items-center justify-center border-r-2 border-dashed border-[#1c0f0d]/30 bg-circus py-4 text-cream">
                <dt className="sr-only">Date</dt>
                <dd className="tracked text-xs">{weekday}</dd>
                <dd className="font-display text-4xl leading-none">{Number(day)}</dd>
                <dd className="tracked text-xs">{month}</dd>
              </div>
              <div className="space-y-3 px-5 py-4">
                <div>
                  <dt className="tracked text-[0.65rem] font-bold text-circus">When</dt>
                  <dd className="font-bold">{formatEventDateTime(event.date)}</dd>
                </div>
                {where && (
                  <div>
                    <dt className="tracked text-[0.65rem] font-bold text-circus">Where</dt>
                    <dd className="font-bold">{where}</dd>
                  </div>
                )}
              </div>
            </dl>
            {hasDescription && (
              <div className="order-4 text-cream/85 [&_a]:text-ember [&_h2]:text-cream [&_h3]:text-cream">
                <RichText data={event.description} />
              </div>
            )}
            <div className="order-5">
              <Lineup djs={event.djs} others={event.lineup} />
            </div>
          </div>
          <div className="contents md:block md:space-y-8">
            {img && (
              <div className="order-1 mx-auto w-4/5 rotate-2 bg-cream p-2 pb-8 shadow-2xl md:w-full">
                <div className="relative aspect-[4/5] overflow-hidden">
                  <Image src={img.url} alt={img.alt} fill sizes="(min-width: 768px) 40vw, 80vw" className="object-cover" />
                </div>
              </div>
            )}
            {(settings || event.ticketUrl) && (
              <div id="tickets" className="order-3 scroll-mt-24">
                {settings ? (
                  <div className="stub bg-cream text-[#1c0f0d]">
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
                  </div>
                ) : (
                  <a
                    href={event.ticketUrl!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="tracked flex items-center justify-center gap-2 bg-circus px-6 py-4 font-bold text-cream hover:bg-ember"
                  >
                    Get tickets <ArrowIcon className="h-5 w-5" />
                  </a>
                )}
              </div>
            )}
            <Link href="/events" className="tracked order-6 block text-center text-xs text-dust underline">
              All events
            </Link>
          </div>
        </div>
      </article>
      {showBar && <EventBuyBar tier={tier} ticketUrl={event.ticketUrl} />}
      {gallery && (
        <section id="gallery" aria-labelledby="gallery-heading" className="relative z-10 scroll-mt-24 border-t-2 border-oxblood bg-night px-4 py-16 md:px-6">
          <div className="mx-auto max-w-6xl">
            <h2 id="gallery-heading" className="rough mb-8 font-display text-4xl text-cream md:text-5xl">
              Photos
            </h2>
            <GalleryPhotos photos={gallery.photos} title={event.title} />
            {gallery.photographer && (
              <p className="tracked mt-6 text-xs text-dust/70">Photos by {gallery.photographer}</p>
            )}
          </div>
        </section>
      )}
    </>
  )
}
