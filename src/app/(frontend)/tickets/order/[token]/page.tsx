import QRCode from 'qrcode'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { PageHero } from '@/components/PageHero'
import { AutoRefresh } from '@/components/tickets/AutoRefresh'
import type { Event, TicketTier } from '@/payload-types'
import { getClient } from '@/lib/data'
import { formatEventDateTime } from '@/lib/format'
import { ticketingDeps } from '@/lib/ticketing/deps'
import { locationOf } from '@/lib/venues'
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
  const expired = order.status === 'pending' && gaveUp(order.expiresAt)

  return (
    <>
      <PageHero title={paid ? "You're in!" : 'Your order'} intro={`${event.title} · ${formatEventDateTime(event.date)}`} />
      <section className="paper px-6 pb-20 pt-12">
        <div className="mx-auto max-w-xl space-y-6">
          <p className="tracked text-sm">
            Order <strong>{order.orderNumber}</strong> · {locationOf(event)}
          </p>

          {order.status === 'pending' && !expired && (
            <div role="status" className="rounded-lg border-2 border-circus bg-cream/70 p-5">
              <p className="font-bold">Confirming your payment…</p>
              <p className="text-sm text-sepia">This page updates by itself. Your tickets will also arrive by email.</p>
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
            <div role="status" className="rounded-lg border-2 border-circus bg-cream/70 p-5">
              <p className="font-bold">This order wasn&apos;t paid in time, so the tickets were released.</p>
              <Link href={`/events/${event.slug}`} className="underline">
                Try again
              </Link>
            </div>
          )}
          {order.status === 'refunded' && (
            <p role="status" className="rounded-lg border-2 border-circus bg-cream/70 p-5 font-bold">
              This order was refunded. Its tickets no longer work.
            </p>
          )}

          {paid && (
            <>
              <p>
                Show a code at the door. Each one lets one person in, once. We&apos;ve emailed them to {order.buyerEmail} too.
              </p>
              <ol className="grid gap-6 sm:grid-cols-2">
                {tickets.map((t, i) => (
                  <li key={t.id} className="rounded-lg border-2 border-dashed border-circus bg-white p-4 text-center" data-testid="ticket">
                    <p className="tracked text-xs text-sepia">
                      Ticket {i + 1} of {tickets.length} · {(t.tier as TicketTier)?.name}
                    </p>
                    <div className="mx-auto my-3 w-48" dangerouslySetInnerHTML={{ __html: qrs[i] }} />
                    <p className="font-mono text-sm">{t.code}</p>
                    {t.status === 'checked-in' && <p className="tracked mt-1 text-xs text-circus">Checked in</p>}
                  </li>
                ))}
              </ol>
              <p className="text-sm">Total paid: {formatCents(toCents(order.total))}</p>
            </>
          )}
          <p className="text-xs text-sepia">{settings.refundPolicy}</p>
          {settings.supportEmail && (
            <p className="text-xs text-sepia">
              Questions? <a href={`mailto:${settings.supportEmail}`} className="underline">{settings.supportEmail}</a>
            </p>
          )}
        </div>
      </section>
    </>
  )
}
