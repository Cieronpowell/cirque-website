// @vitest-environment node
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'

let payload: Payload
const tag = `int-dj-${Date.now()}`

describe('DJs collection', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })

  afterAll(async () => {
    await payload.delete({ collection: 'events', where: { title: { contains: tag } } })
    await payload.delete({ collection: 'djs', where: { name: { contains: tag } } })
  })

  it('generates a unique slug from the DJ name and keeps genres in order', async () => {
    const a = await payload.create({ collection: 'djs', data: { name: `Spin ${tag}`, genres: ['Techno', 'House'] } })
    const b = await payload.create({ collection: 'djs', data: { name: `Spin ${tag}` } })
    expect(a.slug).toBe(`spin-${tag}`)
    expect(b.slug).toBe(`spin-${tag}-2`)
    expect(a.genres).toEqual(['Techno', 'House'])
  })

  it('rejects a link that is not a web address', async () => {
    await expect(
      payload.create({ collection: 'djs', data: { name: `Bad ${tag}`, links: { soundcloud: 'javascript:alert(1)' } } }),
    ).rejects.toThrow(/soundcloud/i)
  })

  it('is readable by the public but only editable by admins', async () => {
    const dj = await payload.create({ collection: 'djs', data: { name: `Public ${tag}` } })
    const found = await payload.find({ collection: 'djs', where: { id: { equals: dj.id } }, overrideAccess: false })
    expect(found.totalDocs).toBe(1)
    await expect(
      payload.update({ collection: 'djs', id: dj.id, data: { name: 'Hacked' }, overrideAccess: false }),
    ).rejects.toThrow()
  })

  it('links DJs to events in set order and finds the events a DJ plays', async () => {
    const first = await payload.create({ collection: 'djs', data: { name: `Opener ${tag}` } })
    const second = await payload.create({ collection: 'djs', data: { name: `Headliner ${tag}` } })
    const event = await payload.create({
      collection: 'events',
      data: {
        title: `Night ${tag}`,
        date: new Date(Date.now() + 86_400_000).toISOString(),
        category: 'club-nights',
        djs: [second.id, first.id],
        _status: 'published',
      },
      depth: 1,
    })
    expect((event.djs ?? []).map((d) => (typeof d === 'object' ? d.name : d))).toEqual([
      `Headliner ${tag}`,
      `Opener ${tag}`,
    ])

    const forOpener = await payload.find({
      collection: 'events',
      where: { and: [{ _status: { equals: 'published' } }, { djs: { in: [first.id] } }] },
      overrideAccess: false,
    })
    expect(forOpener.docs.map((e) => e.id)).toEqual([event.id])
  })

  it('drops a deleted DJ from event lineups', async () => {
    const dj = await payload.create({ collection: 'djs', data: { name: `Gone ${tag}` } })
    const event = await payload.create({
      collection: 'events',
      data: { title: `Gone night ${tag}`, date: new Date().toISOString(), category: 'events', djs: [dj.id], _status: 'published' },
    })
    await payload.delete({ collection: 'djs', id: dj.id })
    const after = await payload.findByID({ collection: 'events', id: event.id, depth: 0 })
    expect(after.djs ?? []).toEqual([])
  })
})
