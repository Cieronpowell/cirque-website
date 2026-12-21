// @vitest-environment node
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import { sellsTickets } from '@/components/EventStub'
import { getUpcomingEvents } from '@/lib/data'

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
