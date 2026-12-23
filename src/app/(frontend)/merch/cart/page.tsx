import { notFound } from 'next/navigation'

import { MerchCheckout } from '@/components/merch/MerchCheckout'
import { PageHero } from '@/components/PageHero'
import { getClient, getMerch, legalPagesOn } from '@/lib/data'
import { isFeatureOn } from '@/lib/featureFlags'
import { formatEventDateTime } from '@/lib/format'
import { getMerchSettings, pickupEvents } from '@/lib/merch/service'
import { shopProducts } from '@/lib/merch/stock'
import { cardFormConfig } from '@/lib/ticketing/env'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Your cart', robots: { index: false } }

export default async function CartPage() {
  const payload = await getClient()
  if (!(await isFeatureOn(payload, 'merchShop'))) notFound()
  const [items, events, settings, legal] = await Promise.all([
    getMerch(),
    pickupEvents(payload),
    getMerchSettings(payload),
    legalPagesOn(),
  ])
  return (
    <>
      <PageHero title="Your cart" />
      <section className="relative z-10 bg-ink px-4 pb-20 pt-10 md:px-6">
        <div className="stub mx-auto max-w-xl bg-cream text-stub-ink shadow-xl">
          <MerchCheckout
            products={await shopProducts(payload, items)}
            events={events.map((e) => ({ id: String(e.id), label: `${e.title}, ${formatEventDateTime(e.date)}` }))}
            cardForm={cardFormConfig()}
            shipping={{ enabled: settings.shippingEnabled, price: settings.shippingPrice }}
            gstEnabled={settings.gstEnabled}
            gstRate={settings.gstRate}
            policy={settings.policy}
            termsLink={legal}
          />
        </div>
      </section>
    </>
  )
}
