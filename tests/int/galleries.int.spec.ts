// @vitest-environment node
import { getPayload, type Payload, type PayloadRequest } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { cronToken } from '@/lib/cronAuth'
import { createGalleriesForEndedEvents } from '@/lib/galleries'
import { galleryEndpoints } from '@/lib/galleryEndpoints'
import config from '@/payload.config'

let payload: Payload
const tag = `int-gal-${Date.now()}`
const date = new Date(Date.now() - 7 * 86_400_000).toISOString()
const future = new Date(Date.now() + 7 * 86_400_000).toISOString()
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
  'base64',
)

const galleriesOf = async (eventId: number) =>
  (await payload.find({ collection: 'galleries', where: { event: { equals: eventId } }, depth: 0 })).docs

describe('Event galleries', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })

  afterAll(async () => {
    await payload.delete({ collection: 'galleries', where: { title: { contains: tag } } })
    await payload.delete({ collection: 'events', where: { title: { contains: tag } } })
    await payload.delete({ collection: 'media', where: { alt: { contains: tag } } })
  })

  it('creates one gallery, titled after the event, when an event that has ended is published', async () => {
    const ev = await payload.create({
      collection: 'events',
      data: { title: `Show ${tag}`, date, category: 'club-nights', _status: 'published' },
    })
    const found = await galleriesOf(ev.id)
    expect(found).toHaveLength(1)
    expect(found[0].title).toBe(`Show ${tag}`)

    // Saving again doesn't make a second one.
    await payload.update({ collection: 'events', id: ev.id, data: { summary: 'Updated' } })
    expect(await galleriesOf(ev.id)).toHaveLength(1)
  })

  it('gives an upcoming event no gallery until it has ended', async () => {
    const ev = await payload.create({
      collection: 'events',
      data: { title: `Soon ${tag}`, date: future, category: 'club-nights', _status: 'published' },
    })
    expect(await galleriesOf(ev.id)).toHaveLength(0)
    expect(await createGalleriesForEndedEvents(payload)).not.toContain(ev.id)
    expect(await galleriesOf(ev.id)).toHaveLength(0)

    // A week later the hourly job makes it, once.
    const later = new Date(Date.now() + 14 * 86_400_000)
    expect(await createGalleriesForEndedEvents(payload, later)).toContain(ev.id)
    expect(await createGalleriesForEndedEvents(payload, later)).not.toContain(ev.id)
    const [g] = await galleriesOf(ev.id)
    expect(g.title).toBe(`Soon ${tag}`)
  })

  it('the hourly job skips drafts', async () => {
    const ev = await payload.create({
      collection: 'events',
      data: { title: `Draft past ${tag}`, date, category: 'club-nights', _status: 'draft' },
      draft: true,
    })
    expect(await createGalleriesForEndedEvents(payload)).not.toContain(ev.id)
    expect(await galleriesOf(ev.id)).toHaveLength(0)
  })

  it('the cron endpoint needs the scheduled job token', async () => {
    const handler = galleryEndpoints[0].handler
    const call = (authorization?: string) =>
      handler({ payload, headers: new Headers(authorization ? { authorization } : {}) } as unknown as PayloadRequest)
    expect((await call()).status).toBe(401)
    expect((await call('Cron nope')).status).toBe(401)
    const ok = await call(`Cron ${await cronToken(process.env.PAYLOAD_SECRET!)}`)
    expect(ok.status).toBe(200)
    expect(await ok.json()).toMatchObject({ ok: true })
  })

  it('waits for a draft event to be published', async () => {
    const ev = await payload.create({
      collection: 'events',
      data: { title: `Draft ${tag}`, date, category: 'club-nights', _status: 'draft' },
      draft: true,
    })
    expect(await galleriesOf(ev.id)).toHaveLength(0)
    await payload.update({ collection: 'events', id: ev.id, data: { _status: 'published' } })
    expect(await galleriesOf(ev.id)).toHaveLength(1)
  })

  it('allows only one gallery per event', async () => {
    const ev = await payload.create({
      collection: 'events',
      data: { title: `Unique ${tag}`, date, category: 'club-nights', _status: 'published' },
    })
    await expect(
      payload.create({ collection: 'galleries', data: { title: `Dupe ${tag}`, event: ev.id } }),
    ).rejects.toThrow()
  })

  it('is readable by the public but only editable by admins', async () => {
    const ev = await payload.create({
      collection: 'events',
      data: { title: `Access ${tag}`, date, category: 'club-nights', _status: 'published' },
    })
    const [g] = await galleriesOf(ev.id)
    const pub = await payload.find({ collection: 'galleries', where: { id: { equals: g.id } }, overrideAccess: false })
    expect(pub.totalDocs).toBe(1)
    await expect(
      payload.update({ collection: 'galleries', id: g.id, data: { title: 'Hacked' }, overrideAccess: false }),
    ).rejects.toThrow()
  })

  it("hides a gallery from the public once its event goes back to draft", async () => {
    const ev = await payload.create({
      collection: 'events',
      data: { title: `Unpublished ${tag}`, date, category: 'club-nights', _status: 'published' },
    })
    const [g] = await galleriesOf(ev.id)
    const loose = await payload.create({ collection: 'galleries', data: { title: `Loose ${tag}` } })
    const publicIds = async () =>
      (await payload.find({ collection: 'galleries', where: { title: { contains: tag } }, limit: 100, depth: 0, overrideAccess: false })).docs.map((d) => d.id)
    expect(await publicIds()).toEqual(expect.arrayContaining([g.id, loose.id]))

    await payload.update({ collection: 'events', id: ev.id, data: { _status: 'draft' } })
    const ids = await publicIds()
    expect(ids).not.toContain(g.id)
    expect(ids).toContain(loose.id)
    // Admins still see it.
    expect((await galleriesOf(ev.id)).map((d) => d.id)).toEqual([g.id])
  })

  it('can list only galleries that have photos', async () => {
    const ev = await payload.create({
      collection: 'events',
      data: { title: `Listed ${tag}`, date, category: 'club-nights', _status: 'published' },
    })
    const img = await payload.create({
      collection: 'media',
      data: { alt: `Listed ${tag}` },
      file: { data: png, mimetype: 'image/png', name: `${tag}-listed.png`, size: png.length },
    })
    const [withPhotos] = await galleriesOf(ev.id)
    await payload.update({ collection: 'galleries', id: withPhotos.id, data: { photos: [{ image: img.id }, { image: img.id }] } })
    const res = await payload.find({
      collection: 'galleries',
      where: { and: [{ title: { contains: tag } }, { 'photos.image': { exists: true } }] },
      limit: 100,
      depth: 0,
    })
    // Listed once, even with two photos.
    expect(res.docs.map((d) => d.id)).toEqual([withPhotos.id])
  })

  it('stores photos in order with captions, and finds galleries by photo', async () => {
    const ev = await payload.create({
      collection: 'events',
      data: { title: `Photos ${tag}`, date, category: 'club-nights', _status: 'published' },
    })
    const file = (n: number) => ({ data: png, mimetype: 'image/png', name: `${tag}-${n}.png`, size: png.length })
    const a = await payload.create({ collection: 'media', data: { alt: `A ${tag}` }, file: file(1) })
    const b = await payload.create({ collection: 'media', data: { alt: `B ${tag}` }, file: file(2) })
    const [g] = await galleriesOf(ev.id)
    await payload.update({
      collection: 'galleries',
      id: g.id,
      data: { photos: [{ image: b.id, caption: 'Second upload first' }, { image: a.id }] },
    })
    const full = await payload.findByID({ collection: 'galleries', id: g.id, depth: 1 })
    expect(full.photos?.map((p) => (typeof p.image === 'object' ? p.image.alt : p.image))).toEqual([`B ${tag}`, `A ${tag}`])
    expect(full.photos?.[0].caption).toBe('Second upload first')

    const byPhoto = await payload.find({ collection: 'galleries', where: { 'photos.image': { in: [a.id] } }, depth: 0 })
    expect(byPhoto.docs.map((d) => d.id)).toEqual([g.id])
  })
})
