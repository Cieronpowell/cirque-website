import QRCode from 'qrcode'
import { headers } from 'next/headers'
import Link from '@/components/SiteLink'
import { notFound } from 'next/navigation'

import { AddToCalendar } from '@/components/AddToCalendar'
import { CrewPanel } from '@/components/crews/CrewPanel'
import { CheckJunk } from '@/components/CheckJunk'
import { PageHero } from '@/components/PageHero'
import { PassOnTicket } from '@/components/passOn/PassOnTicket'
import { AddToWallet } from '@/components/tickets/AddToWallet'
import { AutoRefresh } from '@/components/tickets/AutoRefresh'
import type { Event, TicketTier } from '@/payload-types'
import { cameraPhase, SHOTS_PER_ROLL } from '@/lib/camera/rules'
import { cleanName, MAX_MEMBER_NAME } from '@/lib/crews/names'
import { crewOfOrder } from '@/lib/crews/service'
import { getClient } from '@/lib/data'
import { hasEnded } from '@/lib/eventQueries'
import { eventDateParts, formatEventDateTime } from '@/lib/format'
import { isFeatureOn } from '@/lib/featureFlags'
import { rewardWords } from '@/lib/stamps/reward'
import { passedOnTickets, passOnByTicket } from '@/lib/passOn/waitlist'
import { siteUrl } from '@/lib/ticketing/env'
import { ticketingDeps } from '@/lib/ticketing/deps'
import { locationOf, placeOf } from '@/lib/venues'
import { canUseAppleWallet } from '@/lib/wallet/device'
import { walletFromEnv } from '@/lib/wallet/signer'
import { formatCents, toCents } from '@/lib/ticketing/money'
import { findOrderByToken, getTicketingSettings, orderTickets, syncOrderWithSquare } from '@/lib/ticketing/service'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Your tickets', robots: { index: false } }

/** Square checkout pages stay open a while after our hold ends; after 30 more minutes, stop waiting. */
function gaveUp(expiresAt: string | null | undefined) {
  return Boolean(expiresAt && new Date(expiresAt).getTime() < Date.now() - 30 * 60_000)
}

/** The hold has run out, so don't send the fan back to pay for tickets that may be gone. */
function holdOver(expiresAt: string | null | undefined) {
  return Boolean(expiresAt && new Date(expiresAt).getTime() < Date.now())
}

type Props = { params: Promise<{ token: string }> }

export default async function OrderPage({ params }: Props) {
  const { token } = await params
  const payload = await getClient()
  let order = await findOrderByToken(payload, token)
  if (!order) notFound()

  if (order.status === 'pending') {
    await syncOrderWithSquare(ticketingDeps(payload), order)
    order = (await findOrderByToken(payload, token))!
  }
  const event = order.event as Event
  const paid = order.status === 'paid' || order.status === 'comp'
  const tickets = paid ? await orderTickets(payload, order.id) : []
  const qrs = await Promise.all(tickets.map((t) => QRCode.toString(t.code, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' })))
  const settings = await getTicketingSettings(payload)
  const wallet =
    paid &&
    canUseAppleWallet((await headers()).get('user-agent')) &&
    walletFromEnv() !== null &&
    (await isFeatureOn(payload, 'appleWallet'))
  const passOn = paid ? await passOnByTicket(payload, order, tickets) : {}
  const passedOn = paid || order.status === 'refunded' ? await passedOnTickets(payload, order.id) : []
  const allPassedOn = passedOn.length > 0 && tickets.length === 0
  const stampCard = paid && (await isFeatureOn(payload, 'handStamps'))
  const stampReward = stampCard ? rewardWords(settings.stamps) : null
  const calendar = paid && event._status === 'published' && !hasEnded(event) && (await isFeatureOn(payload, 'addToCalendar'))
  const showCrew = paid && tickets.length > 0 && !hasEnded(event) && (await isFeatureOn(payload, 'crews'))
  const crew = showCrew ? await crewOfOrder(payload, order) : null
  const camera = paid && (await isFeatureOn(payload, 'nightCamera')) ? cameraPhase(event) : null
  const { weekday, day, month } = eventDateParts(event.date)
  const expired = order.status === 'pending' && gaveUp(order.expiresAt)

  return (
    <>
      <PageHero title={paid && !allPassedOn ? "You're in!" : 'Your order'} intro={`${event.title} · ${formatEventDateTime(event.date)}`} />
      <section className="relative z-10 bg-ink px-4 pb-20 pt-10 text-cream/90 md:px-6">
        <div className="mx-auto max-w-xl space-y-6">
          <p className="tracked text-xs text-dust">
            Order <strong className="text-cream">{order.orderNumber}</strong> · {locationOf(event)}
          </p>

          {order.status === 'pending' && !expired && (
            <div role="status" className="border-l-4 border-circus bg-cream p-5 text-stub-ink">
              <p className="font-bold">Confirming your payment…</p>
              <p className="text-sm text-stub-ink/75">This page updates by itself. Your tickets will also arrive by email.</p>
              {order.square?.paymentLinkUrl && !holdOver(order.expiresAt) && (
                <p className="mt-2 text-sm">
                  Didn&apos;t finish paying?{' '}
                  <a href={order.square.paymentLinkUrl} className="underline">
                    Go back to the payment page
                  </a>
                  .
                </p>
              )}
              <AutoRefresh />
            </div>
          )}
          {(order.status === 'expired' || expired) && (
            <div role="status" className="border-l-4 border-circus bg-cream p-5 text-stub-ink">
              <p className="font-bold">This order wasn&apos;t paid in time, so the tickets were released.</p>
              <Link href={`/events/${event.slug}`} className="underline">
                Try again
              </Link>
            </div>
          )}
          {passedOn.length > 0 && (
            <div className="border-l-4 border-circus bg-cream p-5 text-stub-ink" data-testid="passed-on">
              <p className="font-bold">{passedOn.length === 1 ? 'You passed on a ticket.' : `You passed on ${passedOn.length} tickets.`}</p>
              <p className="text-sm text-stub-ink/75">
                {passedOn.every((p) => p.sent)
                  ? `${formatCents(passedOn.reduce((n, p) => n + p.payback, 0))} went back to your card. It can take a few days to show.`
                  : `${formatCents(passedOn.reduce((n, p) => n + p.payback, 0))} is going back to your card.`}
              </p>
            </div>
          )}
          {order.status === 'refunded' && !allPassedOn && (
            <p className="border-l-4 border-circus bg-cream p-5 font-bold text-stub-ink">
              This order was refunded. Its tickets no longer work.
            </p>
          )}

          {paid && (
            <>
              {!allPassedOn && (
                <p>
                  Show a code at the door. Each one lets one person in, once. We&apos;ve emailed them to {order.buyerEmail} too.{' '}
                  <CheckJunk />
                </p>
              )}
              {calendar && tickets.length > 0 && <AddToCalendar event={event} />}
              <ol className="grid gap-6 sm:grid-cols-2">
                {tickets.map((t, i) => (
                  <li key={t.id} className="stub bg-cream px-6 pb-5 pt-4 text-center text-stub-ink shadow-xl" data-testid="ticket">
                    <p className="tracked border-b-2 border-dashed border-stub-ink/30 pb-3 text-xs font-bold text-circus">
                      Ticket {i + 1} of {tickets.length} · {(t.tier as TicketTier)?.name}
                    </p>
                    <div
                      role="img"
                      aria-label={`QR code for ticket ${i + 1}`}
                      className="mx-auto my-4 w-48 bg-white p-2"
                      dangerouslySetInnerHTML={{ __html: qrs[i] }}
                    />
                    <p className="font-mono text-sm">{t.code}</p>
                    {wallet && t.status === 'valid' && <AddToWallet code={t.code} label={`ticket ${i + 1}`} />}
                    {(camera === 'open' || camera === 'ready') && (
                      <Link href={`/tickets/camera/${t.code}`} className="tracked mt-3 block bg-circus px-3 py-3 text-xs font-bold text-cream hover:bg-flare">
                        {camera === 'open' ? 'Open the camera' : 'See the photos'}
                        <span className="sr-only"> for ticket {i + 1}</span>
                      </Link>
                    )}
                    {passOn[t.id] && <PassOnTicket orderToken={token} ticketId={String(t.id)} label={`ticket ${i + 1}`} {...passOn[t.id]} />}
                    {t.status === 'checked-in' && <p className="stamp mt-2 -rotate-3 text-circus">Checked in</p>}
                  </li>
                ))}
              </ol>
              {stampCard && (
                <p data-testid="stamp-note" className="border-l-4 border-circus bg-cream p-5 text-stub-ink">
                  <strong>Come out, get stamped.</strong> Every night you come to puts a stamp on your card. The link to it is in your
                  ticket email.{stampReward && ` Fill all ${settings.stamps.size} spots and you get ${stampReward}.`}
                </p>
              )}
              {(camera === 'early' || camera === 'developing') && (
                <p data-testid="camera-note" className="border-l-4 border-circus bg-cream p-5 text-stub-ink">
                  {camera === 'early' ? (
                    <>
                      <strong>{tickets.length === 1 ? 'Your ticket comes' : 'Each ticket comes'} with a disposable camera.</strong>{' '}
                      {SHOTS_PER_ROLL} shots, on your phone. It opens on this page on the night.
                    </>
                  ) : (
                    <>
                      <strong>Your photos are developing.</strong> They&apos;ll be on this page at noon.
                    </>
                  )}
                </p>
              )}
              {showCrew && (
                <CrewPanel
                  token={token}
                  tickets={tickets.length}
                  crew={crew && { name: crew.name, startedIt: crew.startedIt, heads: crew.heads, link: `${siteUrl()}/crew/${crew.code}` }}
                  buyerFirstName={cleanName(order.buyerName.trim().split(/\s/)[0], MAX_MEMBER_NAME)}
                  event={{ title: event.title, when: `${weekday} ${Number(day)} ${month}`, where: placeOf(event).name }}
                  reward={settings.crewReward}
                />
              )}
              <p className="tracked text-xs text-dust">Total paid: {formatCents(toCents(order.total))}</p>
            </>
          )}
          <p className="text-xs text-dust/80">{settings.refundPolicy}</p>
          {settings.supportEmail && (
            <p className="text-xs text-dust/80">
              Questions?{' '}
              <a href={`mailto:${settings.supportEmail}`} className="underline">
                {settings.supportEmail}
              </a>
            </p>
          )}
        </div>
      </section>
    </>
  )
}
