import { notFound } from 'next/navigation'

import { PageHero } from '@/components/PageHero'
import { getClient } from '@/lib/data'
import { fakePayAction } from '@/lib/ticketing/actions'
import { paymentMode } from '@/lib/ticketing/env'
import { formatCents, toCents } from '@/lib/ticketing/money'
import { findOrderByToken } from '@/lib/ticketing/service'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Test payment', robots: { index: false } }

/** Stand-in for the Square checkout page in local development and automated tests. */
export default async function FakePayPage({ params }: { params: Promise<{ token: string }> }) {
  if (paymentMode() !== 'fake') notFound()
  const { token } = await params
  const order = await findOrderByToken(await getClient(), token)
  if (!order) notFound()
  return (
    <>
      <PageHero title="Test payment" intro="Square is in test mode. No card is charged." />
      <section className="paper px-6 pb-20 pt-12">
        <form action={fakePayAction} className="mx-auto max-w-md space-y-4 text-center">
          <input type="hidden" name="token" value={token} />
          <p>
            Order {order.orderNumber}: <strong>{formatCents(toCents(order.total))}</strong>
          </p>
          <button type="submit" className="tracked rounded-sm bg-circus px-6 py-4 font-bold text-cream">
            Pay (test)
          </button>
        </form>
      </section>
    </>
  )
}
