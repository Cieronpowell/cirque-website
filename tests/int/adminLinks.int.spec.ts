// @vitest-environment node
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'

let payload: Payload
const tag = `int-links-${Date.now()}`
const soon = () => new Date(Date.now() + 7 * 86_400_000).toISOString()

const ids = (join: unknown) =>
  ((join as { docs?: unknown[] } | undefined)?.docs ?? []).map((d) => (typeof d === 'object' && d ? (d as { id: number }).id : d))

describe('Linked records in the admin (events, DJs, tickets, money)', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })

  afterAll(async () => {
    const events = await payload.find({ collection: 'events', where: { title: { contains: tag } }, draft: true, limit: 50 })
    const eventIds = events.docs.map((e) => e.id)
    if (eventIds.length) {
      await payload.delete({ collection: 'ticket-tiers', where: { event: { in: eventIds } } })
      await payload.delete({ collection: 'ledger-entries', where: { event: { in: eventIds } } })
    }
    await payload.delete({ collection: 'events', where: { title: { contains: tag } } })
    await payload.delete({ collection: 'djs', where: { name: { contains: tag } } })
  })

  it("shows a DJ's events, and an event's ticket tiers and money, to admins", async () => {
    const dj = await payload.create({ collection: 'djs', data: { name: `Linked ${tag}` } })
    const event = await payload.create({
      collection: 'events',
      data: { title: `Linked night ${tag}`, date: soon(), category: 'club-nights', djs: [dj.id], _status: 'published' },
    })
    const tier = await payload.create({
      collection: 'ticket-tiers',
      data: { event: event.id, name: 'Early bird', price: 20, capacity: 100 },
    })
    const cost = await payload.create({
      collection: 'ledger-entries',
      data: { event: event.id, type: 'expense', category: 'venue', description: 'Room hire', amount: 500, date: soon() },
    })

    const djAgain = await payload.findByID({ collection: 'djs', id: dj.id, depth: 0 })
    expect(ids(djAgain.events)).toContain(event.id)

    const eventAgain = await payload.findByID({ collection: 'events', id: event.id, depth: 0 })
    expect(ids(eventAgain.ticketTiers)).toEqual([tier.id])
    expect(ids(eventAgain.money)).toEqual([cost.id])
  })

  it("keeps draft events off a DJ's public profile and money out of public event reads", async () => {
    const dj = await payload.create({ collection: 'djs', data: { name: `Private ${tag}` } })
    const draft = await payload.create({
      collection: 'events',
      data: { title: `Secret night ${tag}`, date: soon(), category: 'club-nights', djs: [dj.id], _status: 'draft' },
      draft: true,
    })
    const live = await payload.create({
      collection: 'events',
      data: { title: `Open night ${tag}`, date: soon(), category: 'club-nights', djs: [dj.id], _status: 'published' },
    })
    await payload.create({
      collection: 'ledger-entries',
      data: { event: live.id, type: 'expense', category: 'artists', description: 'DJ fee', amount: 300, date: soon() },
    })

    const publicDj = await payload.findByID({ collection: 'djs', id: dj.id, depth: 0, overrideAccess: false })
    expect(ids(publicDj.events)).toContain(live.id)
    expect(ids(publicDj.events)).not.toContain(draft.id)

    const publicEvent = await payload.findByID({ collection: 'events', id: live.id, depth: 0, overrideAccess: false })
    expect(ids(publicEvent.money)).toEqual([])
  })
})
