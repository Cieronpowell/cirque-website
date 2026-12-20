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

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAABAAAAAMCAIAAADkharWAAAAF0lEQVR4nGM8KCTPQApgIkn1qIYRpAEASJABCsbuhFkAAAAASUVORK5CYII=',
  'base64',
)

describe('Tagging DJs in media', () => {
  const mtag = `int-media-${Date.now()}`
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })
  afterAll(async () => {
    await payload.delete({ collection: 'media', where: { alt: { contains: mtag } } })
    await payload.delete({ collection: 'djs', where: { name: { contains: mtag } } })
  })

  const upload = (alt: string, djs: number[]) =>
    payload.create({
      collection: 'media',
      data: { alt, djs },
      file: { data: png, mimetype: 'image/png', name: `${alt.replace(/\W+/g, '-')}.png`, size: png.length },
    })

  it('finds the photos a DJ is tagged in, publicly', async () => {
    const a = await payload.create({ collection: 'djs', data: { name: `Tagged ${mtag}` } })
    const b = await payload.create({ collection: 'djs', data: { name: `Other ${mtag}` } })
    const both = await upload(`Both ${mtag}`, [a.id, b.id])
    const onlyB = await upload(`Only B ${mtag}`, [b.id])
    await upload(`Nobody ${mtag}`, [])

    const forA = await payload.find({ collection: 'media', where: { djs: { in: [a.id] } }, overrideAccess: false })
    expect(forA.docs.map((m) => m.id)).toEqual([both.id])
    const forB = await payload.find({ collection: 'media', where: { djs: { in: [b.id] } }, sort: 'createdAt', overrideAccess: false })
    expect(forB.docs.map((m) => m.id)).toEqual([both.id, onlyB.id])
  })

  it('removes the tag, not the photo, when a DJ is deleted', async () => {
    const dj = await payload.create({ collection: 'djs', data: { name: `Leaving ${mtag}` } })
    const photo = await upload(`Leaving photo ${mtag}`, [dj.id])
    await payload.delete({ collection: 'djs', id: dj.id })
    const after = await payload.findByID({ collection: 'media', id: photo.id, depth: 0 })
    expect(after.djs ?? []).toEqual([])
  })

  it('only lets admins tag photos', async () => {
    const dj = await payload.create({ collection: 'djs', data: { name: `Locked ${mtag}` } })
    const photo = await upload(`Locked photo ${mtag}`, [])
    await expect(
      payload.update({ collection: 'media', id: photo.id, data: { djs: [dj.id] }, overrideAccess: false }),
    ).rejects.toThrow()
  })
})
