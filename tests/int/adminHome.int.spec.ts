// @vitest-environment node
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { loadHomeData } from '@/lib/admin/homeData'

let payload: Payload
const tag = `int-home-${Date.now()}`
const now = new Date()
const at = (days: number) => new Date(now.getTime() + days * 86_400_000).toISOString()

describe('Admin Home data', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })

  afterAll(async () => {
    const events = await payload.find({ collection: 'events', where: { title: { contains: tag } }, draft: true, limit: 50 })
    const ids = events.docs.map((e) => e.id)
    if (ids.length) {
      for (const c of ['tickets', 'orders', 'ticket-tiers', 'ledger-entries', 'galleries'] as const) {
        await payload.delete({ collection: c, where: { event: { in: ids } }, overrideAccess: true })
      }
    }
    await payload.delete({ collection: 'events', where: { title: { contains: tag } } })
    await payload.delete({ collection: 'djs', where: { name: { contains: tag } } })
    await payload.delete({ collection: 'subscribers', where: { email: { contains: tag } } })
    await payload.delete({ collection: 'venues', where: { name: { contains: tag } } })
  })

  it('builds Coming up, Needs you and the month from real records', async () => {
    const before = await loadHomeData(payload, now)

    const dj = await payload.create({ collection: 'djs', data: { name: `Mira ${tag}` } })
    const glc = await payload.create({ collection: 'venues', data: { name: `GLC ${tag}` } })
    const live = await payload.create({
      collection: 'events',
      data: { title: `Live ${tag}`, date: at(3), venue: glc.id, category: 'club-nights', djs: [dj.id], _status: 'published' },
    })
    const draft = await payload.create({
      collection: 'events',
      data: { title: `Draft ${tag}`, date: at(5), category: 'club-nights', _status: 'draft' },
      draft: true,
    })
    const ended = await payload.create({
      collection: 'events',
      data: { title: `Ended ${tag}`, date: at(-3), category: 'club-nights', djs: [dj.id], _status: 'published' },
    })

    // A long run that started before the 60-day window but ended inside it still gets nagged.
    const longRun = await payload.create({
      collection: 'events',
      data: { title: `Long run ${tag}`, date: at(-70), endDate: at(-2), category: 'festival', djs: [dj.id], _status: 'published' },
    })
    await payload.create({
      collection: 'ledger-entries',
      data: { event: longRun.id, type: 'expense', category: 'venue', description: 'Site', amount: 100, date: at(-2) },
    })

    const tier = await payload.create({ collection: 'ticket-tiers', data: { event: live.id, name: 'GA', price: 25, capacity: 100 } })
    await payload.create({ collection: 'ticket-tiers', data: { event: live.id, name: 'Off', price: 5, capacity: 50, active: false } })
    const order = await payload.create({
      collection: 'orders',
      overrideAccess: true,
      data: {
        orderNumber: `H-${tag}`,
        status: 'paid',
        event: live.id,
        buyerName: 'Fan',
        buyerEmail: `fan-${tag}@example.com`,
        accessToken: `tok-${tag}`,
        items: [{ tier: tier.id, name: 'GA', quantity: 3, unitPrice: 25 }],
        total: 75,
        paidAt: now.toISOString(),
      },
    })
    for (const [i, status] of (['valid', 'checked-in', 'void'] as const).entries()) {
      await payload.create({
        collection: 'tickets',
        overrideAccess: true,
        data: { code: `HOME${i}${Date.now()}`, event: live.id, tier: tier.id, order: order.id, status },
      })
    }
    await payload.create({ collection: 'subscribers', data: { email: `fan-${tag}@example.com` } })

    const data = await loadHomeData(payload, now)

    const mine = data.comingUp.filter((r) => r.title.includes(tag))
    expect(mine.map((r) => [r.title, r.sold, r.capacity, r.status])).toEqual([
      [`Live ${tag}`, 2, 100, 'On sale'],
      [`Draft ${tag}`, 0, 0, 'Draft'],
    ])
    expect(mine[0]).toMatchObject({ venue: `GLC ${tag}`, lineup: [`Mira ${tag}`], href: `/admin/collections/events/${live.id}` })

    const needs = data.needsYou.filter((n) => n.text.includes(tag)).map((n) => [n.kind, n.href])
    const galleryLink = async (id: number) => {
      const g = (await payload.find({ collection: 'galleries', where: { event: { equals: id } } })).docs[0]
      return g ? `/admin/collections/galleries/${g.id}` : `/admin/collections/events/${id}`
    }
    expect(needs).toEqual([
      ['Draft', `/admin/collections/events/${draft.id}`],
      ['Missing', `/admin/collections/events/${live.id}`], // no poster
      ['Photos', await galleryLink(longRun.id)], // ended 2 days ago, most recent first
      ['Photos', await galleryLink(ended.id)],
      ['Money', `/admin/collections/events/${ended.id}`],
    ])

    expect(data.month.ticketsSold - before.month.ticketsSold).toBe(3)
    expect(data.month.ticketSales - before.month.ticketSales).toBe(7500)
    expect(data.month.signups - before.month.signups).toBe(1)

    // Logging a cost clears the Money nag.
    await payload.create({
      collection: 'ledger-entries',
      data: { event: ended.id, type: 'expense', category: 'venue', description: 'Room', amount: 100, date: at(-3) },
    })
    const after = await loadHomeData(payload, now)
    expect(after.needsYou.filter((n) => n.text.includes(tag)).map((n) => n.kind)).not.toContain('Money')
  })
})
