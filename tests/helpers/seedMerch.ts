import { getPayload } from 'payload'

import config from '../../src/payload.config.js'
import { switchFeatures } from './seedTickets'

export const MERCH_EVENT = 'E2E Merch Night'
export const MERCH_TEE = 'E2E Big Top Tee'
export const MERCH_FAN = 'e2e-merch@example.com'

/** An event to collect at, and a tee with 2 in M and none in L. */
export async function seedMerch() {
  const payload = await getPayload({ config })
  await cleanupMerch()
  await switchFeatures(['merchShop'])
  await payload.create({
    collection: 'events',
    data: { title: MERCH_EVENT, slug: 'e2e-merch-night', date: new Date(Date.now() + 3 * 864e5).toISOString(), category: 'club-nights', _status: 'published' },
  })
  await payload.create({
    collection: 'merch',
    data: { name: MERCH_TEE, price: 40, available: true, stock: [{ size: 'M', quantity: 2 }, { size: 'L', quantity: 0 }] },
  })
}

export async function cleanupMerch() {
  const payload = await getPayload({ config })
  await switchFeatures([])
  await payload.delete({ collection: 'merch-orders', where: { buyerEmail: { equals: MERCH_FAN } }, overrideAccess: true })
  await payload.delete({ collection: 'merch', where: { name: { equals: MERCH_TEE } } })
  await payload.delete({ collection: 'events', where: { slug: { equals: 'e2e-merch-night' } } })
}
