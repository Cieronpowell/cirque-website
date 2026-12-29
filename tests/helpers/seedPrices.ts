import { getPayload } from 'payload'

import config from '../../src/payload.config.js'

export const PROMO_ONCE = 'E2E-TWENTY'
export const PROMO_FREE = 'E2E-FREE'
export const GST_NUMBER = '12345 6789 RT0001'

/** 5% GST, a 20% off code that works once, and a 100% off code. */
export async function seedPrices() {
  const payload = await getPayload({ config })
  await cleanupPrices()
  await payload.create({ collection: 'promo-codes', data: { code: PROMO_ONCE, discountType: 'percent', amount: 20, maxUses: 1 } })
  await payload.create({ collection: 'promo-codes', data: { code: PROMO_FREE, discountType: 'percent', amount: 100 } })
  await payload.updateGlobal({ slug: 'ticketing-settings', data: { gst: { enabled: true, rate: 5, number: GST_NUMBER } } })
}

/** Run after the orders that used the codes are gone. */
export async function cleanupPrices() {
  const payload = await getPayload({ config })
  await payload.delete({ collection: 'promo-codes', where: { code: { in: [PROMO_ONCE, PROMO_FREE] } } })
  await payload.updateGlobal({ slug: 'ticketing-settings', data: { gst: { enabled: false } } })
}

/** Local delivery and its price, or back to how it starts. */
export async function setDelivery(shippingEnabled: boolean, shippingPrice: number) {
  const payload = await getPayload({ config })
  await payload.updateGlobal({ slug: 'merch-settings', data: { shippingEnabled, shippingPrice } })
}
