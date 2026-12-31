import Link from '@/components/SiteLink'
import { notFound } from 'next/navigation'

import { AddToCalendar } from '@/components/AddToCalendar'
import { ArrowIcon } from '@/components/Icons'
import { EventBuyBar } from '@/components/EventBuyBar'
import { GalleryPhotos } from '@/components/GalleryPhotos'
import { Lineup } from '@/components/Lineup'
import { PageHero } from '@/components/PageHero'
import { TonightPanel } from '@/components/plan/TonightPanel'
import { RichText } from '@/components/RichText'
import { JoinWaitlist } from '@/components/passOn/JoinWaitlist'
import { TicketPicker } from '@/components/tickets/TicketPicker'
import { VenueDetails } from '@/components/VenueDetails'
import { designForVisitor } from '@/designs'
import { Prints } from '@/components/camera/Prints'
import { SHOTS_PER_ROLL } from '@/lib/camera/rules'
import { sharedShots } from '@/lib/camera/service'
import { findCrew } from '@/lib/crews/service'
import { getClient, getEventBySlug, getEventGallery, legalPagesOn, linkPreviewsOn } from '@/lib/data'
import { canJoinWaitlist } from '@/lib/passOn/waitlist'
import { cardFormConfig } from '@/lib/ticketing/env'
import { toCents } from '@/lib/ticketing/money'
import { eventTiers, getTicketingSettings } from '@/lib/ticketing/service'
import { categoryLabel, eventDateParts, formatEventDateTime } from '@/lib/format'
import { isFeatureOn } from '@/lib/featureFlags'
import { currentTier } from '@/lib/eventDisplay'
import { hasEnded } from '@/lib/eventQueries'
import { eventPreviewText, pagePreview } from '@/lib/linkPreview'
import { loadTonight } from '@/lib/plan/tonightStore'
import { mediaOf } from '@/lib/media'
import { locationOf, venueOf } from '@/lib/venues'
import { Photo } from '@/components/Photo'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ crew?: string | string[] }> }

export async function generateMetadata({ params }: Props) {
  const event = await getEventBySlug((await params).slug)
  if (!event) return { title: 'Page not found' }
  const { title, image, slug } = event
  return {
    title,
    description: event.summary ?? undefined,
    ...((await linkPreviewsOn()) && pagePreview({ title, description: eventPreviewText(event), path: `/events/${slug}`, image })),
  }
}

export default async function EventPage({ params, searchParams }: Props) {
  const event = await getEventBySlug((await params).slug)
  if (!event) notFound()
  const img = mediaOf(event.image)
  const payload = await getClient()
  const now = new Date()
  const [tiers, gallery, legal, { EventHero }, tonight, calendar] = await Promise.all([
    eventTiers(payload, event),
    getEventGallery(event.id),
    legalPagesOn(),
    designForVisitor(),
    loadTonight(payload, event, now),
    isFeatureOn(payload, 'addToCalendar'),
  ])
  const shots = await sharedShots(payload, event.id)
  const settings = tiers.length ? await getTicketingSettings(payload) : null
  // From a crew's link. One for another event is ignored.
  const { crew: crewCode } = await searchParams
  const crew = settings && crewCode ? await findCrew(payload, crewCode) : null
  const hasDescription = Boolean(event.description?.root?.children?.length)

  // Keep selling through the night (or every day of a festival), not just until doors.
  const over = hasEnded(event)
  // Same source of truth as the page: the on-site picker when the site sells tickets, else the link.
  const tier = settings ? currentTier(tiers) : null
  const ticketUrl = settings ? null : event.ticketUrl
  const venue = venueOf(event.venue)
  const where = locationOf(event)
  const { weekday, month, day } = eventDateParts(event.date)
  const waitlist = tier === 'sold-out' && (await canJoinWaitlist(payload, event))
  const showBar = !over && (tier !== null || !!ticketUrl)

  return (
    <>
      {EventHero ? (
        <EventHero event={event} onSale={showBar} />
      ) : (
        <PageHero
          title={event.title}
          kicker={[categoryLabel(event.category), venue?.name || event.city].filter(Boolean).join(' · ')}
          intro={event.summary ?? undefined}
        />
      )}
      <article className="relative z-10 bg-ink px-4 pb-16 pt-10 md:px-6 md:pb-24">
        {tonight && <TonightPanel tonight={tonight} at={(now.getTime() - Date.parse(event.date)) / 60_000} />}
        <div className="mx-auto grid max-w-5xl gap-8 md:grid-cols-[1.3fr_1fr] md:grid-rows-[auto_auto_auto_1fr] md:gap-x-12 md:gap-y-10">
          <div
            data-testid="event-info"
            className="stub grid grid-cols-[78px_minmax(0,1fr)] self-start bg-cream text-stub-ink md:col-start-1 md:row-start-1 md:grid-cols-[96px_minmax(0,1fr)]"
          >
            {/* The same date is spelled out under When, so screen readers skip this one. */}
            <div aria-hidden className="flex flex-col items-center justify-center border-r-2 border-dashed border-stub-ink/30 bg-circus py-4 text-cream">
              <span className="tracked text-xs">{weekday}</span>
              <span className="font-display text-4xl leading-none">{Number(day)}</span>
              <span className="tracked text-xs">{month}</span>
            </div>
            <dl className="space-y-3 px-5 py-4">
              <div>
                <dt className="tracked text-xs font-bold text-circus">When</dt>
                <dd className="font-bold">{formatEventDateTime(event.date)}</dd>
                {calendar && !over && (
                  <dd>
                    <AddToCalendar event={event} />
                  </dd>
                )}
              </div>
              {where && (
                <div>
                  <dt className="tracked text-xs font-bold text-circus">Where</dt>
                  <dd className="font-bold">{where}</dd>
                </div>
              )}
            </dl>
          </div>
          {/* Phones read top to bottom: date, flyer, tickets, details, lineup. On desktop this
              column spans every row; the last row is flexible so it never stretches the others. */}
          <div className="space-y-8 md:col-start-2 md:row-span-4 md:row-start-1">
            {img && (
              <div className="mx-auto w-4/5 rotate-2 bg-cream p-2 pb-8 shadow-2xl md:w-full">
                <div className="relative aspect-[4/5] overflow-hidden">
                  <Photo src={img.url} srcSet={img.srcSet} alt={img.alt} fill sizes="(min-width: 768px) 40vw, 80vw" className="object-cover" />
                </div>
              </div>
            )}
            {over ? (
              <p className="stub bg-cream px-7 py-5 text-center text-stub-ink">This event has finished.</p>
            ) : (settings || event.ticketUrl) && (
              <div id="tickets" className="scroll-mt-24">
                {settings ? (
                  <div className="stub bg-cream text-stub-ink">
                    <TicketPicker
                      eventId={String(event.id)}
                      tiers={tiers.map((t) => ({
                        id: String(t.id),
                        name: t.name,
                        description: t.description,
                        price: toCents(t.price),
                        remaining: t.remaining,
                        maxPerBuyer: t.maxPerBuyer,
                        state: t.state,
                      }))}
                      cardForm={cardFormConfig()}
                      bookingFeePerTicket={settings.bookingFeePerTicket}
                      gstEnabled={settings.gstEnabled}
                      gstRate={settings.gstRate}
                      maxPerOrder={settings.maxTicketsPerOrder}
                      refundPolicy={settings.refundPolicy}
                      termsLink={legal}
                      crew={crew?.event.id === event.id ? { code: crew.code, name: crew.name } : null}
                    />
                  </div>
                ) : (
                  <a
                    href={event.ticketUrl!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="tracked flex items-center justify-center gap-2 bg-circus px-6 py-4 font-bold text-cream hover:bg-flare"
                  >
                    Get tickets <ArrowIcon className="h-5 w-5" />
                  </a>
                )}
              </div>
            )}
            {waitlist && (
              <div id="waitlist" className="stub scroll-mt-24 bg-cream text-stub-ink">
                <JoinWaitlist eventId={String(event.id)} />
              </div>
            )}
            {venue && <VenueDetails venue={venue} />}
            <Link href="/events" className="tracked block text-center text-xs text-dust underline">
              All events
            </Link>
          </div>
          {hasDescription && (
            <div className="text-cream/85 md:col-start-1 md:row-start-2 [&_a]:text-ember [&_h2]:text-cream [&_h3]:text-cream">
              <RichText data={event.description} />
            </div>
          )}
          <div className="md:col-start-1 md:row-start-3">
            <Lineup djs={event.djs} others={event.lineup} />
          </div>
        </div>
      </article>
      {showBar && <EventBuyBar tier={tier} ticketUrl={ticketUrl} waitlist={waitlist} />}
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
      {shots.length > 0 && (
        <section id="guest-photos" aria-labelledby="guest-photos-heading" className="relative z-10 scroll-mt-24 border-t-2 border-oxblood bg-ink px-4 py-16 md:px-6">
          <div className="mx-auto max-w-4xl">
            <h2 id="guest-photos-heading" className="rough font-display text-4xl text-cream md:text-5xl">
              From the floor
            </h2>
            <p className="mb-8 mt-2 text-dust">Taken by you lot, {SHOTS_PER_ROLL} shots each.</p>
            <Prints prints={shots.flatMap((s) => (s.url ? [{ id: s.id, url: s.url }] : []))} label={`Guest photo from ${event.title}`} />
          </div>
        </section>
      )}
    </>
  )
}
