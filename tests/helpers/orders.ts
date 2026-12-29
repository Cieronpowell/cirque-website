import { getPayload } from 'payload'

import config from '../../src/payload.config.js'

/** An order as the site has it saved, by its order number. */
export async function findOrder<C extends 'orders' | 'merch-orders'>(collection: C, orderNumber: string) {
  const payload = await getPayload({ config })
  const { docs } = await payload.find({ collection, where: { orderNumber: { equals: orderNumber } }, depth: 0, overrideAccess: true })
  if (docs.length !== 1) throw new Error(`Found ${docs.length} orders numbered ${orderNumber}`)
  return docs[0]
}

/** Makes an unpaid ticket order's hold end a minute ago, instead of waiting for it. */
export async function runOutHold(orderNumber: string) {
  const payload = await getPayload({ config })
  const { id } = await findOrder('orders', orderNumber)
  const data = { expiresAt: new Date(Date.now() - 60_000).toISOString() }
  await payload.update({ collection: 'orders', id, data, overrideAccess: true })
  await payload.update({ collection: 'tickets', where: { order: { equals: id } }, data, overrideAccess: true })
}

/** How many tickets of an event could get someone in. */
export async function liveTickets(slug: string) {
  const payload = await getPayload({ config })
  const { totalDocs } = await payload.count({
    collection: 'tickets',
    where: { and: [{ 'event.slug': { equals: slug } }, { status: { in: ['valid', 'checked-in'] } }] },
    overrideAccess: true,
  })
  return totalDocs
}
