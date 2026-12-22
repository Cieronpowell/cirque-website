// @vitest-environment node
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import { sellsTickets } from '@/components/EventStub'
import { getDJs, getResidents, getUpcomingEvents } from '@/lib/data'

vi.mock('server-only', () => ({}))

let payload: Payload
const tag = `site-${Date.now()}`

describe('event lists on the site', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    for (const [title, sells] of [['On sale', true], ['Free', false]] as const) {
      const event = await payload.create({
        collection: 'events',
        data: { title: `${title} ${tag}`, date: new Date(Date.now() + 36e5).toISOString(), category: 'events', _status: 'published' },
      })
      if (sells) await payload.create({ collection: 'ticket-tiers', data: { event: event.id, name: tag, price: 20, capacity: 10 } })
    }
  })
  afterAll(async () => {
    await payload.delete({ collection: 'ticket-tiers', where: { name: { equals: tag } } })
    await payload.delete({ collection: 'events', where: { title: { contains: tag } } })
  })

  it('know which events sell tickets on the site, however many times they load', async () => {
    // The query once grew on every call until the database refused it.
    for (let i = 0; i < 8; i++) {
      const events = (await getUpcomingEvents()).filter((e) => e.title.includes(tag))
      expect(events.map((e) => [e.title.replace(` ${tag}`, ''), sellsTickets(e)]).sort()).toEqual([['Free', false], ['On sale', true]])
    }
  })
})

describe('residents on the homepage', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    for (const [name, resident] of [['DJ 000b', true], ['000a', true], ['000 Guest', false]] as const) {
      await payload.create({ collection: 'djs', data: { name: `${name} ${tag}`, resident } })
    }
  })
  afterAll(async () => {
    await payload.delete({ collection: 'djs', where: { name: { contains: tag } } })
  })

  it('are the first residents on the DJs page, never guests, and no more than asked for', async () => {
    const first = (await getDJs()).filter((d) => d.resident).slice(0, 2)
    const residents = await getResidents(2)
    expect(residents.map((d) => d.id)).toEqual(first.map((d) => d.id))
    // "DJ " is ignored in the order, so 000a comes before DJ 000b.
    expect(residents.map((d) => d.name)).toEqual([`000a ${tag}`, `DJ 000b ${tag}`])
  })
})
