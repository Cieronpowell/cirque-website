// @vitest-environment node
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { loadVenueOverview } from '@/lib/admin/venueOverview'

let payload: Payload
const tag = `int-venue-overview-${Date.now()}`
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString()

describe('Venue Overview tab', () => {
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

  it("lists the venue's nights with headliner, capacity, stage and profit, and keeps team notes", async () => {
    const venue = await payload.create({
      collection: 'venues',
      data: { name: `Room ${tag}`, capacity: 300, teamNotes: { curfew: '2am' } },
    })
    const other = await payload.create({ collection: 'venues', data: { name: `Elsewhere ${tag}` } })
    const dj = await payload.create({ collection: 'djs', data: { name: `Headliner ${tag}` } })
    const past = await payload.create({
      collection: 'events',
      data: { title: `Past ${tag}`, date: inDays(-10), category: 'club-nights', venue: venue.id, djs: [dj.id], _status: 'published' },
    })
    const soon = await payload.create({
      collection: 'events',
      data: { title: `Soon ${tag}`, date: inDays(10), category: 'club-nights', venue: venue.id, _status: 'published' },
    })
    await payload.create({
      collection: 'events',
      data: { title: `Draft ${tag}`, date: inDays(40), category: 'club-nights', venue: venue.id, _status: 'draft' },
      draft: true,
    })
    await payload.create({
      collection: 'events',
      data: { title: `Not here ${tag}`, date: inDays(5), category: 'club-nights', venue: other.id, _status: 'published' },
    })
    await payload.create({ collection: 'ticket-tiers', data: { event: soon.id, name: 'Early bird', price: 20, capacity: 120, sortOrder: 1 } })
    await payload.create({ collection: 'ticket-tiers', data: { event: soon.id, name: 'Hidden', price: 0, capacity: 50, sortOrder: 2, active: false } })
    await payload.create({
      collection: 'ledger-entries',
      data: { event: past.id, type: 'income', category: 'bar-merch', description: 'Bar split', amount: 800, date: inDays(-9) },
    })
    await payload.create({
      collection: 'ledger-entries',
      data: { event: past.id, type: 'expense', category: 'venue', description: 'Room hire', amount: 300, date: inDays(-12) },
    })

    const o = await loadVenueOverview(payload, venue.id)
    expect(o).not.toBeNull()
    expect(o!.venue.teamNotes?.curfew).toBe('2am')
    expect(o!.nights.map((n) => [n.title, n.stage, n.headliner, n.capacity, n.profit])).toEqual([
      [`Soon ${tag}`, 'on-sale', null, 120, null],
      [`Draft ${tag}`, 'draft', null, 0, null],
      [`Past ${tag}`, 'ended', `Headliner ${tag}`, 0, 50_000],
    ])
    expect(o!.stats).toMatchObject({ nights: 3, played: 1, averageCrowd: null, averageProfit: 50_000 })
    expect(o!.stats.next?.title).toBe(`Soon ${tag}`)
  })

  it('copes with more events than D1 takes in one query', async () => {
    const venue = await payload.create({ collection: 'venues', data: { name: `Busy ${tag}` } })
    let last = 0
    for (let i = 0; i < 45; i++) {
      const e = await payload.create({
        collection: 'events',
        data: { title: `Busy night ${i} ${tag}`, date: inDays(-100 + i), category: 'club-nights', venue: venue.id, _status: 'published' },
      })
      last = e.id
    }
    await payload.create({
      collection: 'ledger-entries',
      data: { event: last, type: 'income', category: 'bar-merch', description: 'Bar split', amount: 100, date: inDays(-50) },
    })
    const o = await loadVenueOverview(payload, venue.id)
    expect(o!.nights).toHaveLength(45)
    expect(o!.nights.find((n) => n.id === last)?.profit).toBe(10_000)
  })

  it('works for a venue with no events, and returns nothing for one that does not exist', async () => {
    const empty = await payload.create({ collection: 'venues', data: { name: `Empty ${tag}` } })
    expect((await loadVenueOverview(payload, empty.id))!.nights).toEqual([])
    expect(await loadVenueOverview(payload, 999_999_999)).toBeNull()
  })
})
