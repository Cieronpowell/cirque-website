import { getPayload } from 'payload'

import config from '../../src/payload.config.js'

const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString()
export const TICKET_EVENT_SLUG = 'e2e-ticketed-night'

/** A published event with two tiers, and a booking fee of $1. */
export async function seedTicketedEvent() {
  const payload = await getPayload({ config })
  await cleanupTickets()
  const event = await payload.create({
    collection: 'events',
    data: { title: 'E2E Ticketed Night', slug: TICKET_EVENT_SLUG, date: inDays(15), category: 'club-nights', venue: 'The GLC', _status: 'published' },
  })
  await payload.create({ collection: 'ticket-tiers', data: { event: event.id, name: 'Early bird', price: 20, capacity: 50, sortOrder: 1 } })
  await payload.create({ collection: 'ticket-tiers', data: { event: event.id, name: 'Tier 1', price: 30, capacity: 50, sortOrder: 2 } })
  await payload.updateGlobal({ slug: 'ticketing-settings', data: { bookingFee: 1, gst: { enabled: false } } })
  return event
}

export async function cleanupTickets() {
  const payload = await getPayload({ config })
  const { docs } = await payload.find({ collection: 'events', where: { slug: { equals: TICKET_EVENT_SLUG } }, depth: 0 })
  for (const e of docs) {
    await payload.delete({ collection: 'tickets', where: { event: { equals: e.id } }, overrideAccess: true })
    await payload.delete({ collection: 'orders', where: { event: { equals: e.id } }, overrideAccess: true })
    await payload.delete({ collection: 'ticket-tiers', where: { event: { equals: e.id } } })
    await payload.delete({ collection: 'ledger-entries', where: { event: { equals: e.id } } })
    await payload.delete({ collection: 'events', id: e.id })
  }
  await payload.updateGlobal({ slug: 'ticketing-settings', data: { bookingFee: 0 } })
}
