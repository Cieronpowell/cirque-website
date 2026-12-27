// @vitest-environment node
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, expect, it } from 'vitest'

import config from '@/payload.config'
import { eventTiers } from '@/lib/ticketing/service'
import { NIGHTLY_SLUG, prepareNightlyEvent } from '@/seed/nightlyEvent'

let payload: Payload
const DAY = 864e5
const others = 'int-nightly-other'

const cleanup = async () => {
  for (const slug of [NIGHTLY_SLUG, others]) {
    const { docs } = await payload.find({ collection: 'events', where: { slug: { equals: slug } }, depth: 0 })
    for (const { id } of docs) {
      const event = { event: { equals: id } }
      await payload.delete({ collection: 'tickets', where: event, overrideAccess: true })
      await payload.delete({ collection: 'orders', where: event, overrideAccess: true })
      await payload.delete({ collection: 'ticket-tiers', where: event })
      await payload.delete({ collection: 'events', id })
    }
  }
}
const order = (event: number, orderNumber: string) =>
  payload.create({
    collection: 'orders',
    overrideAccess: true,
    data: { event, orderNumber, accessToken: orderNumber.padEnd(32, 'A'), status: 'refunded', buyerName: 'Nightly', buyerEmail: 'n@example.com', total: 1 },
  })

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  await cleanup()
})
afterAll(cleanup)

it('makes the event once, puts it back on sale, and clears only its own old orders', async () => {
  const { eventId } = await prepareNightlyEvent(payload)
  const other = await payload.create({ collection: 'events', data: { title: 'Other', slug: others, date: new Date().toISOString(), category: 'club-nights' } })
  await order(eventId, 'NIGHTLYOLD')
  await order(other.id, 'NIGHTLYOTHER')

  // Someone ended sales by hand; a day later it's fixed, and the order is too new to clear.
  await payload.update({ collection: 'ticket-tiers', where: { event: { equals: eventId } }, data: { active: false, capacity: 0 } })
  expect(await prepareNightlyEvent(payload, new Date(Date.now() + DAY))).toEqual({ eventId, removed: 0 })
  const event = await payload.findByID({ collection: 'events', id: eventId, depth: 0 })
  expect(await eventTiers(payload, event)).toMatchObject([{ name: 'Test ticket', price: 1, state: 'on-sale' }])

  expect(await prepareNightlyEvent(payload, new Date(Date.now() + 15 * DAY))).toEqual({ eventId, removed: 1 })
  const left = await payload.find({ collection: 'orders', where: { orderNumber: { like: 'NIGHTLY' } }, overrideAccess: true })
  expect(left.docs.map((o) => o.orderNumber)).toEqual(['NIGHTLYOTHER'])
})
