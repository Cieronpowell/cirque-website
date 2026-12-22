// @vitest-environment node
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { loadDjOverview } from '@/lib/admin/djOverview'
import { loadEventOverview } from '@/lib/admin/eventOverview'

let payload: Payload
const tag = `int-overview-${Date.now()}`
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString()

describe('Overview tabs', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })

  afterAll(async () => {
    const events = await payload.find({ collection: 'events', where: { title: { contains: tag } }, draft: true, limit: 50 })
    const ids = events.docs.map((e) => e.id)
    if (ids.length) {
      await payload.delete({ collection: 'ticket-tiers', where: { event: { in: ids } } })
      await payload.delete({ collection: 'ledger-entries', where: { event: { in: ids } } })
    }
    await payload.delete({ collection: 'events', where: { title: { contains: tag } } })
    await payload.delete({ collection: 'djs', where: { name: { contains: tag } } })
    await payload.delete({ collection: 'venues', where: { name: { contains: tag } } })
  })

  it("brings an event's lineup, tiers and money together", async () => {
    const dj = await payload.create({ collection: 'djs', data: { name: `Headliner ${tag}` } })
    const event = await payload.create({
      collection: 'events',
      data: { title: `Night ${tag}`, date: inDays(14), category: 'club-nights', djs: [dj.id], lineup: [{ name: 'Guest' }], _status: 'published' },
    })
    await payload.create({ collection: 'ticket-tiers', data: { event: event.id, name: 'Tier 2', price: 30, capacity: 100, sortOrder: 2 } })
    await payload.create({ collection: 'ticket-tiers', data: { event: event.id, name: 'Early bird', price: 20, capacity: 50, sortOrder: 1 } })
    await payload.create({
      collection: 'ledger-entries',
      data: { event: event.id, type: 'expense', category: 'artists', description: 'Headliner fee', amount: 300, date: inDays(1) },
    })
    await payload.create({
      collection: 'ledger-entries',
      data: { event: event.id, type: 'income', category: 'bar-merch', description: 'Bar split', amount: 500, date: inDays(15) },
    })

    const o = await loadEventOverview(payload, event.id)
    expect(o).not.toBeNull()
    expect(o!.stage).toBe('on-sale')
    expect(o!.djs.map((d) => d.name)).toEqual([`Headliner ${tag}`])
    expect(o!.tiers.map((t) => [t.name, t.state])).toEqual([
      ['Early bird', 'on-sale'],
      ['Tier 2', 'locked'],
    ])
    expect(o!.capacity).toBe(150)
    expect(o!.sold).toBe(0)
    expect(o!.money.expenses).toBe(30000)
    expect(o!.money.profit).toBe(20000)
    expect(o!.checklist.find((c) => c.label === 'Tickets on sale or a ticket link')?.done).toBe(true)
  })

  it('returns nothing for an event that does not exist', async () => {
    expect(await loadEventOverview(payload, 999_999_999)).toBeNull()
  })

  it("shows a DJ's upcoming drafts and past nights with their set", async () => {
    const dj = await payload.create({ collection: 'djs', data: { name: `Resident ${tag}` } })
    const other = await payload.create({ collection: 'djs', data: { name: `Opener ${tag}` } })
    const venue = await payload.create({ collection: 'venues', data: { name: `Room ${tag}` } })
    await payload.create({
      collection: 'events',
      data: { title: `Past ${tag}`, date: inDays(-20), category: 'club-nights', venue: venue.id, djs: [other.id, dj.id], _status: 'published' },
    })
    await payload.create({
      collection: 'events',
      data: { title: `Draft ${tag}`, date: inDays(30), category: 'club-nights', djs: [dj.id], _status: 'draft' },
      draft: true,
    })

    const o = await loadDjOverview(payload, dj.id)
    expect(o!.upcoming.map((g) => [g.title, g._status])).toEqual([[`Draft ${tag}`, 'draft']])
    expect(o!.played.map((g) => [g.title, g.slot, g.ofSlots])).toEqual([[`Past ${tag}`, 2, 2]])
    // The venue's name, not its id, and nothing when there's no venue.
    expect([o!.played[0].venue, o!.upcoming[0].venue]).toEqual([`Room ${tag}`, null])
  })
})
