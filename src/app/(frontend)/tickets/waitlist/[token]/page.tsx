import { notFound } from 'next/navigation'

import { PageHero } from '@/components/PageHero'
import { ChangePlace } from '@/components/passOn/ChangePlace'
import { OfferedTicket } from '@/components/passOn/OfferedTicket'
import Link from '@/components/SiteLink'
import type { Event } from '@/payload-types'
import { getClient, legalPagesOn } from '@/lib/data'
import { formatEventDateTime } from '@/lib/format'
import { findPlace, placeInLine, waitlistOn } from '@/lib/passOn/waitlist'
import { ticketingDeps } from '@/lib/ticketing/deps'
import { cardFormConfig } from '@/lib/ticketing/env'
import { getTicketingSettings } from '@/lib/ticketing/service'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Your place in line', robots: { index: false } }

type Props = { params: Promise<{ token: string }> }

const TEXT = {
  unconfirmed: { heading: 'One more step', body: "You're not in line yet. Confirm your place, and we'll email you when a ticket comes up for you." },
  bought: { heading: "You're in!", body: 'You bought your ticket. We emailed it to you, with a link to your order.' },
  missed: { heading: 'That one went to the next person', body: 'Your time to buy it ran out. You can go back to the end of the line for the next one.' },
  left: { heading: "You've left the waitlist", body: "We won't offer you a ticket. Changed your mind? You can go back to the end of the line." },
  closed: { heading: 'The waitlist has closed', body: "It's too close to the night to offer any more tickets. Sorry we couldn't get you one this time." },
}

/** Where the links in waitlist emails go: someone's place in line, and the ticket saved for them when it's their turn. */
export default async function WaitlistPage({ params }: Props) {
  const { token } = await params
  const payload = await getClient()
  const entry = (await waitlistOn(payload)) ? await findPlace(payload, token) : null
  const event = entry?.event as Event | undefined
  if (!entry || event?._status !== 'published') notFound()
  const place = await placeInLine(ticketingDeps(payload), entry)
  const [settings, legal] = await Promise.all([getTicketingSettings(payload), legalPagesOn()])
  return (
    <>
      <PageHero kicker="Waitlist" title={event.title} intro={formatEventDateTime(event.date)} />
      <section className="relative z-10 bg-ink px-4 pb-20 pt-10 md:px-6">
        <div className="mx-auto max-w-md space-y-6">
          <div className="stub bg-cream text-stub-ink shadow-2xl" data-testid="place" data-state={place.state}>
            {place.state === 'offered' ? (
              <OfferedTicket
                {...place}
                token={token}
                title={event.title}
                until={formatEventDateTime(place.until)}
                buyer={{ name: entry.name, email: entry.email }}
                cardForm={cardFormConfig()}
                refundPolicy={settings.refundPolicy}
                termsLink={legal}
              />
            ) : (
              <div className="space-y-4 px-7 py-6 md:px-8">
                {place.state === 'waiting' ? (
                  <>
                    <h2 className="rough font-display text-3xl text-circus">{place.ahead === 0 ? "You're next in line" : `${place.ahead} ahead of you`}</h2>
                    <p>When someone passes on a ticket and it&apos;s your turn, we&apos;ll email you. You&apos;ll have a limited time to buy it, so keep an eye on your inbox.</p>
                  </>
                ) : (
                  <>
                    <h2 className="rough font-display text-3xl text-circus">{TEXT[place.state].heading}</h2>
                    <p>{TEXT[place.state].body}</p>
                  </>
                )}
                {place.state === 'unconfirmed' && <ChangePlace token={token} to="confirm" />}
                {(place.state === 'missed' || place.state === 'left') && <ChangePlace token={token} to="rejoin" />}
              </div>
            )}
          </div>
          {(place.state === 'waiting' || place.state === 'offered') && (
            <div className="bg-cream px-7 py-3 text-center text-stub-ink">
              <ChangePlace token={token} to="leave" />
            </div>
          )}
          <Link href={`/events/${event.slug}`} className="tracked block text-center text-xs text-dust underline">
            About the night
          </Link>
        </div>
      </section>
    </>
  )
}
