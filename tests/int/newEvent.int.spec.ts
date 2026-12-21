// @vitest-environment node
import { getPayload, type Payload, type PayloadRequest } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import { createNewEvent, newEventEndpoints } from '@/lib/admin/createNewEvent'
import type { NewEventInput } from '@/lib/admin/newEvent'
import { loadNewEventOptions } from '@/lib/admin/newEventOptions'

let payload: Payload
const tag = `int-new-${Date.now()}`
const soon = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString()

const base = (over: Partial<NewEventInput> = {}): NewEventInput => ({
  title: `Night ${tag}`,
  date: soon(20),
  category: 'club-nights',
  lineup: [],
  tickets: { mode: 'none' },
  publish: false,
  ...over,
})

describe('Add an event (server side)', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })

  afterAll(async () => {
    const events = await payload.find({ collection: 'events', where: { title: { contains: tag } }, draft: true, limit: 50 })
    const ids = events.docs.map((e) => e.id)
    if (ids.length) await payload.delete({ collection: 'ticket-tiers', where: { event: { in: ids } } })
    await payload.delete({ collection: 'events', where: { title: { contains: tag } } })
    await payload.delete({ collection: 'djs', where: { name: { contains: tag } } })
    await payload.delete({ collection: 'venues', where: { name: { contains: tag } } })
  })

  it('makes the event, new DJs and tiers in one go, keeping the running order', async () => {
    const rae = await payload.create({ collection: 'djs', data: { name: `Rae ${tag}` } })
    const res = await createNewEvent(
      payload,
      base({
        title: `Published ${tag}`,
        lineup: [{ newDj: { name: `Okapi ${tag}`, link: 'https://soundcloud.com/okapi' } }, { id: rae.id }],
        tickets: { mode: 'tiers', tiers: [{ name: 'Early bird', price: 20, capacity: 50, maxPerBuyer: 1 }, { name: 'Tier 1', price: 28, capacity: 150 }] },
        publish: true,
      }),
    )
    expect(res.ok).toBe(true)
    if (!res.ok) return
    const event = await payload.findByID({ collection: 'events', id: res.id, depth: 1 })
    expect(event._status).toBe('published')
    expect((event.djs ?? []).map((d) => (typeof d === 'object' ? d.name : d))).toEqual([`Okapi ${tag}`, `Rae ${tag}`])
    const okapi = event.djs?.[0]
    expect(typeof okapi === 'object' && okapi?.links?.soundcloud).toBe('https://soundcloud.com/okapi')
    const tiers = await payload.find({ collection: 'ticket-tiers', where: { event: { equals: res.id } }, sort: 'sortOrder' })
    expect(tiers.docs.map((t) => [t.name, t.price, t.capacity, t.maxPerBuyer, t.sortOrder])).toEqual([
      ['Early bird', 20, 50, 1, 1],
      ['Tier 1', 28, 150, null, 2],
    ])
  })

  it('reuses a DJ who already has a profile with the same name', async () => {
    const existing = await payload.create({ collection: 'djs', data: { name: `Twin ${tag}` } })
    const res = await createNewEvent(payload, base({ lineup: [{ newDj: { name: `Twin ${tag}` } }] }))
    expect(res.ok && res.newDjIds).toEqual([])
    const all = await payload.find({ collection: 'djs', where: { name: { equals: `Twin ${tag}` } } })
    expect(all.docs.map((d) => d.id)).toEqual([existing.id])
  })

  it('keeps a draft off the website', async () => {
    const res = await createNewEvent(payload, base({ title: `Draft ${tag}` }))
    if (!res.ok) throw new Error('expected ok')
    const publicRead = await payload.find({ collection: 'events', where: { id: { equals: res.id } }, overrideAccess: false })
    expect(publicRead.totalDocs).toBe(0)
  })

  it('returns plain errors and creates nothing when something is missing', async () => {
    const res = await createNewEvent(payload, base({ title: '', tickets: { mode: 'link', url: 'nope' } }))
    expect(res).toEqual({ ok: false, errors: { title: 'Give the event a name.', tickets: 'Paste the full ticket link, starting with https://' } })
  })

  it('gives a plain error for a DJ or venue that has since been removed, and creates nothing', async () => {
    const res = await createNewEvent(
      payload,
      base({ title: `Stale ${tag}`, venue: { id: 999_999_998 }, lineup: [{ newDj: { name: `Fresh ${tag}` } }, { id: 999_999_999 }] }),
    )
    expect(res).toEqual({
      ok: false,
      errors: {
        venue: 'That venue has been removed. Pick another or add it again.',
        'lineup.1': 'This DJ has been removed. Take them off or add them again.',
      },
    })
    expect((await payload.find({ collection: 'djs', where: { name: { equals: `Fresh ${tag}` } } })).totalDocs).toBe(0)
    expect((await payload.find({ collection: 'events', where: { title: { equals: `Stale ${tag}` } }, draft: true })).totalDocs).toBe(0)
  })

  it('removes what it made if a later step fails', async () => {
    const realCreate = payload.create.bind(payload)
    const spy = vi.spyOn(payload, 'create').mockImplementation(((args: Parameters<Payload['create']>[0]) => {
      if (args.collection === 'ticket-tiers') throw new Error('database went away')
      return realCreate(args)
    }) as Payload['create'])
    try {
      await expect(
        createNewEvent(
          payload,
          base({
            title: `Broken ${tag}`,
            venue: { newVenue: { name: `Ghost room ${tag}` } },
            lineup: [{ newDj: { name: `Ghost ${tag}` } }],
            tickets: { mode: 'tiers', tiers: [{ name: 'Early bird', price: 20, capacity: 50 }] },
          }),
        ),
      ).rejects.toThrow('database went away')
    } finally {
      spy.mockRestore()
    }
    expect((await payload.find({ collection: 'venues', where: { name: { equals: `Ghost room ${tag}` } } })).totalDocs).toBe(0)
    expect((await payload.find({ collection: 'djs', where: { name: { equals: `Ghost ${tag}` } } })).totalDocs).toBe(0)
    expect((await payload.find({ collection: 'events', where: { title: { equals: `Broken ${tag}` } }, draft: true })).totalDocs).toBe(0)
  })

  it('makes a new venue once and reuses it by name, then offers it next time', async () => {
    const first = await createNewEvent(payload, base({ title: `Venue A ${tag}`, venue: { newVenue: { name: `Room ${tag}`, capacity: 250 } } }))
    const second = await createNewEvent(payload, base({ title: `Venue B ${tag}`, venue: { newVenue: { name: `Room ${tag}` } } }))
    if (!first.ok || !second.ok) throw new Error('expected ok')
    const rooms = await payload.find({ collection: 'venues', where: { name: { equals: `Room ${tag}` } } })
    expect(rooms.docs.map((v) => v.capacity)).toEqual([250])
    const a = await payload.findByID({ collection: 'events', id: first.id, depth: 0, draft: true })
    const b = await payload.findByID({ collection: 'events', id: second.id, depth: 0, draft: true })
    expect([a.venue, b.venue]).toEqual([rooms.docs[0].id, rooms.docs[0].id])

    const options = await loadNewEventOptions(payload)
    expect(options.venues.find((v) => v.name === `Room ${tag}`)?.meta).toContain('holds 250')
    expect(options.djs.some((d) => d.name === `Rae ${tag}`)).toBe(true)
  })

  it('only lets admins use the endpoint', async () => {
    const handler = newEventEndpoints[0].handler
    const req = (user: unknown) => ({ user, payload, json: async () => base() }) as unknown as PayloadRequest
    expect((await handler(req(null))).status).toBe(401)
    expect((await handler(req({ id: 1, role: 'door' }))).status).toBe(403)
    const ok = await handler(req({ id: 1, role: 'admin' }))
    expect(ok.status).toBe(201)
  })
})
