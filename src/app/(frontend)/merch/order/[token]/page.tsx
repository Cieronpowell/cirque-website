import Link from '@/components/SiteLink'
import { notFound } from 'next/navigation'

import { CheckJunk } from '@/components/CheckJunk'
import { PageHero } from '@/components/PageHero'
import { AutoRefresh } from '@/components/tickets/AutoRefresh'
import { getClient } from '@/lib/data'
import { addressLine } from '@/lib/merch/address'
import { lineLabel } from '@/lib/merch/email'
import { findMerchOrderByToken, getMerchSettings, pickupOf, syncMerchOrder } from '@/lib/merch/service'
import { ticketingDeps } from '@/lib/ticketing/deps'
import { formatCents, toCents } from '@/lib/ticketing/money'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Your order', robots: { index: false } }

type Props = { params: Promise<{ token: string }> }

/** After 30 minutes past the hold, stop waiting for a payment to show up. */
const gaveUp = (expiresAt?: string | null) => Boolean(expiresAt && new Date(expiresAt).getTime() < Date.now() - 30 * 60_000)

export default async function MerchOrderPage({ params }: Props) {
  const { token } = await params
  const payload = await getClient()
  let order = await findMerchOrderByToken(payload, token)
  if (!order) notFound()
  // Also when the hold has just run out: the card may have been charged at the last second.
  if (order.status === 'pending' || (order.status === 'expired' && !gaveUp(order.expiresAt))) {
    await syncMerchOrder(ticketingDeps(payload), order)
    order = (await findMerchOrderByToken(payload, token))!
  }
  const settings = await getMerchSettings(payload)
  const paid = order.status === 'paid'
  const waiting = order.status === 'pending' && !gaveUp(order.expiresAt)
  const pickup = pickupOf(order, settings.pickupNote)
  const partRefund = paid && toCents(order.refundedAmount) > 0

  return (
    <>
      <PageHero title={paid ? 'Order confirmed' : 'Your order'} />
      <section className="relative z-10 bg-ink px-4 pb-20 pt-10 text-cream/90 md:px-6">
        <div className="mx-auto max-w-xl space-y-6">
          {waiting && (
            <div role="status" className="border-l-4 border-circus bg-cream p-5 text-stub-ink">
              <p className="font-bold">Confirming your payment…</p>
              <p className="text-sm text-stub-ink/75">This page updates by itself. We&apos;ll email you too.</p>
              <AutoRefresh />
            </div>
          )}
          {!paid && !waiting && (
            <div role="status" className="border-l-4 border-circus bg-cream p-5 text-stub-ink">
              <p className="font-bold">
                {order.status === 'refunded' ? 'This order was refunded.' : "This order wasn't paid in time, so the items went back on sale."}
              </p>
              <Link href="/merch" className="underline">
                See the merch
              </Link>
            </div>
          )}
          {paid && (
            <div className="stub space-y-5 bg-cream px-7 py-6 text-stub-ink shadow-xl" data-testid="merch-order">
              <div>
                <p className="tracked text-xs text-sepia">Order number</p>
                <p className="font-display text-4xl text-circus" data-testid="order-number">
                  {order.orderNumber}
                </p>
                <p className="text-sm">{order.buyerName}</p>
              </div>
              <div>
                <h2 className="font-bold">{order.delivery === 'ship' ? "We'll deliver it to" : 'Pick it up'}</h2>
                {order.handover === 'done' ? (
                  <p>{order.delivery === 'ship' ? 'Delivered.' : 'Picked up.'}</p>
                ) : order.delivery === 'ship' ? (
                  <p>{addressLine(order.address)}</p>
                ) : pickup ? (
                  <>
                    <p>{pickup.event}</p>
                    <p className="text-sm">
                      {pickup.when}
                      {pickup.where && ` · ${pickup.where}`}
                    </p>
                    <p className="text-sm">{pickup.note}</p>
                  </>
                ) : (
                  <p>We&apos;ll email you about where to collect it.</p>
                )}
              </div>
              <ul className="space-y-1 border-y-2 border-dashed border-stub-ink/30 py-4">
                {(order.items ?? []).map((i) => (
                  <li key={i.id} className="flex justify-between gap-4">
                    <span>{lineLabel({ name: i.name ?? '', size: i.size ?? '', quantity: i.quantity ?? 0 })}</span>
                    <span>{formatCents(toCents(i.unitPrice) * (i.quantity ?? 0))}</span>
                  </li>
                ))}
                {toCents(order.shipping) > 0 && (
                  <li className="flex justify-between gap-4">
                    <span>Delivery</span>
                    <span>{formatCents(toCents(order.shipping))}</span>
                  </li>
                )}
                {toCents(order.gst) > 0 && (
                  <li className="flex justify-between gap-4">
                    <span>GST</span>
                    <span>{formatCents(toCents(order.gst))}</span>
                  </li>
                )}
              </ul>
              <p className="font-bold">Total paid: {formatCents(toCents(order.total))}</p>
              {partRefund && <p className="text-sm">Refunded: {formatCents(toCents(order.refundedAmount))}</p>}
              <p className="text-sm">
                We&apos;ve emailed this to {order.buyerEmail}. <CheckJunk />
              </p>
            </div>
          )}
          <p className="text-xs text-dust/80">{settings.policy}</p>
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
