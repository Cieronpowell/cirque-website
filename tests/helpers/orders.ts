import { getPayload } from 'payload'

import config from '../../src/payload.config.js'

/** An order as the site has it saved, by its order number. */
export async function findOrder<C extends 'orders' | 'merch-orders'>(collection: C, orderNumber: string) {
  const payload = await getPayload({ config })
  const { docs } = await payload.find({ collection, where: { orderNumber: { equals: orderNumber } }, depth: 0, overrideAccess: true })
  if (docs.length !== 1) throw new Error(`Found ${docs.length} orders numbered ${orderNumber}`)
  return docs[0]
}
