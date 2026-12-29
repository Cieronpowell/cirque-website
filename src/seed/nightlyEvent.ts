import type { Payload } from 'payload'

/** The event on the dev site that the nightly test buys a ticket for (docs/live-checks.md). */
export const NIGHTLY_SLUG = 'nightly-test-event'
const DAY = 864e5
/** Long enough to look into a failure, short enough that a year of tests doesn't fill the order list. */
const KEEP_DAYS = 14

/** Makes the event if it isn't there, keeps it on sale, and clears out old test orders. Never touches anything else. */
export async function prepareNightlyEvent(payload: Payload, now = new Date()) {
  const { docs } = await payload.find({
    collection: 'events',
    where: { slug: { equals: NIGHTLY_SLUG } },
    limit: 1,
    depth: 0,
    draft: true,
    overrideAccess: true,
  })
  const data = {
    title: 'Nightly test event (please leave)',
    slug: NIGHTLY_SLUG,
    // Far enough ahead that it comes after the real events.
    date: new Date(now.getTime() + 365 * DAY).toISOString(),
    category: 'club-nights' as const,
    _status: 'published' as const,
  }
  const event = docs[0]
    ? await payload.update({ collection: 'events', id: docs[0].id, data, overrideAccess: true })
    : await payload.create({ collection: 'events', data, overrideAccess: true })

  const tier = { event: event.id, name: 'Test ticket', price: 1, capacity: 50, active: true, maxPerBuyer: null, salesStart: null, salesEnd: null }
  const tiers = await payload.find({ collection: 'ticket-tiers', where: { event: { equals: event.id } }, limit: 1, depth: 0, overrideAccess: true })
  if (tiers.docs[0]) await payload.update({ collection: 'ticket-tiers', id: tiers.docs[0].id, data: tier, overrideAccess: true })
  else await payload.create({ collection: 'ticket-tiers', data: tier, overrideAccess: true })

  const old = await payload.find({
    collection: 'orders',
    where: { and: [{ event: { equals: event.id } }, { createdAt: { less_than: new Date(now.getTime() - KEEP_DAYS * DAY).toISOString() } }] },
    limit: 50,
    depth: 0,
    overrideAccess: true,
  })
  for (const { id } of old.docs) {
    await payload.delete({ collection: 'tickets', where: { order: { equals: id } }, overrideAccess: true })
    await payload.delete({ collection: 'orders', id, overrideAccess: true })
  }
  return { eventId: event.id, removed: old.docs.length }
}
