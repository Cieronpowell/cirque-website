import { getPayload } from 'payload'

import type { FeatureKey } from '../../src/lib/featureFlags'
import { developsAt } from '../../src/lib/camera/rules'
import config from '../../src/payload.config.js'
import type { TicketTier } from '../../src/payload-types'

export const TICKET_EVENT_SLUG = 'e2e-ticketed-night'
export const TICKET_VENUE_SLUG = 'e2e-ticket-venue'
export const doorUser = { email: 'e2e-door@example.com', password: 'door-pass-123' }

/** A published event with two tiers, and a booking fee of $1. */
export async function seedTicketedEvent() {
  const payload = await getPayload({ config })
  await cleanupTickets()
  await payload.create({ collection: 'users', data: { ...doorUser, role: 'door' } })
  const venue = await payload.create({ collection: 'venues', data: { name: 'E2E Ticket Venue', slug: TICKET_VENUE_SLUG } })
  // Doors open in an hour, so the scanner picks this night.
  const event = await payload.create({
    collection: 'events',
    data: { title: 'E2E Ticketed Night', slug: TICKET_EVENT_SLUG, date: new Date(Date.now() + 3600_000).toISOString(), category: 'club-nights', venue: venue.id, _status: 'published' },
  })
  await payload.create({ collection: 'ticket-tiers', data: { event: event.id, name: 'Early bird', price: 20, capacity: 50, sortOrder: 1 } })
  await payload.create({ collection: 'ticket-tiers', data: { event: event.id, name: 'Tier 1', price: 30, capacity: 50, sortOrder: 2 } })
  await payload.updateGlobal({ slug: 'ticketing-settings', data: { bookingFee: 1, gst: { enabled: false } } })
  return event
}

/** Sets which features are on; the rest go off. */
export async function switchFeatures(enabled: FeatureKey[]) {
  const payload = await getPayload({ config })
  await payload.updateGlobal({ slug: 'feature-flags', data: { enabled } })
}

/** Sets the per-person limit on one of the seeded tiers. */
export const limitTier = (name: string, maxPerBuyer: number | null) => changeTier(name, { maxPerBuyer })

/** Moves the seeded night. */
export async function moveEvent(date: string) {
  const payload = await getPayload({ config })
  await payload.update({ collection: 'events', where: { slug: { equals: TICKET_EVENT_SLUG } }, data: { date } })
}

/** Changes one of the seeded tiers. */
export async function changeTier(name: string, data: Partial<Pick<TicketTier, 'price' | 'capacity' | 'maxPerBuyer'>>) {
  const payload = await getPayload({ config })
  const { docs } = await payload.find({ collection: 'events', where: { slug: { equals: TICKET_EVENT_SLUG } }, depth: 0 })
  await payload.update({
    collection: 'ticket-tiers',
    where: { and: [{ event: { equals: docs[0].id } }, { name: { equals: name } }] },
    data,
  })
}

/** Moves the seeded night to `days` from now, along with when its guest photos develop. */
export async function moveNight(days: number) {
  const payload = await getPayload({ config })
  const event = { slug: { equals: TICKET_EVENT_SLUG } }
  const date = new Date(Date.now() + days * 86_400_000).toISOString()
  const { docs } = await payload.update({ collection: 'events', where: event, data: { date } })
  await payload.update({ collection: 'shots', where: { event: { equals: docs[0].id } }, data: { developsAt: developsAt(docs[0]).toISOString() } })
  return docs[0].id
}

/** Puts the first `count` guest photos of the seeded night on the site. */
export async function shareShots(count: number, status: 'shared' | 'new' = 'shared') {
  const payload = await getPayload({ config })
  const { docs } = await payload.find({ collection: 'shots', where: { 'event.slug': { equals: TICKET_EVENT_SLUG } }, sort: 'id', limit: count, depth: 0 })
  for (const { id } of docs) await payload.update({ collection: 'shots', id, data: { status } })
}

/** What the hourly job does to the seeded night's photos once they're old. */
export async function deleteUnsharedShots() {
  const payload = await getPayload({ config })
  await payload.delete({ collection: 'shots', where: { and: [{ 'event.slug': { equals: TICKET_EVENT_SLUG } }, { status: { not_equals: 'shared' } }] } })
}

export async function cleanupTickets() {
  const payload = await getPayload({ config })
  const { docs } = await payload.find({ collection: 'events', where: { slug: { equals: TICKET_EVENT_SLUG } }, depth: 0 })
  for (const e of docs) {
    await payload.delete({ collection: 'ticket-offers', where: { event: { equals: e.id } }, overrideAccess: true })
    await payload.delete({ collection: 'waitlist', where: { event: { equals: e.id } } })
    await payload.delete({ collection: 'shots', where: { event: { equals: e.id } } })
    await payload.delete({ collection: 'tickets', where: { event: { equals: e.id } }, overrideAccess: true })
    await payload.update({ collection: 'orders', where: { event: { equals: e.id } }, data: { crew: null }, overrideAccess: true })
    await payload.delete({ collection: 'crews', where: { event: { equals: e.id } } })
    await payload.delete({ collection: 'orders', where: { event: { equals: e.id } }, overrideAccess: true })
    await payload.delete({ collection: 'guests', where: { event: { equals: e.id } } })
    await payload.delete({ collection: 'ticket-tiers', where: { event: { equals: e.id } } })
    await payload.delete({ collection: 'ledger-entries', where: { event: { equals: e.id } } })
    await payload.delete({ collection: 'events', id: e.id })
  }
  await payload.delete({ collection: 'venues', where: { slug: { equals: TICKET_VENUE_SLUG } } })
  await payload.delete({ collection: 'users', where: { email: { equals: doorUser.email } } })
  await payload.updateGlobal({ slug: 'ticketing-settings', data: { bookingFee: 0, stampCard: { size: 5, reward: null, promoPercent: 50, promoTickets: 1 } } })
}
