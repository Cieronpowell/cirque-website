// @vitest-environment node
import { getPayload, type Payload, type PayloadRequest } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import { addPhotosToGallery, galleryPhotosEndpoints } from '@/lib/admin/galleryPhotos'
import { loadPhotoUploadOptions } from '@/lib/admin/photoUploadOptions'

let payload: Payload
const tag = `int-bulk-${Date.now()}`
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAABAAAAAMCAIAAADkharWAAAAF0lEQVR4nGM8KCTPQApgIkn1qIYRpAEASJABCsbuhFkAAAAASUVORK5CYII=',
  'base64',
)
let made = 0
const photo = async (data: { private?: boolean } = {}) =>
  (
    await payload.create({
      collection: 'media',
      data: { alt: tag, ...data },
      file: { data: png, mimetype: 'image/png', name: `${tag}-${made++}.png`, size: png.length },
    })
  ).id
const imagesOf = async (id: number) =>
  ((await payload.findByID({ collection: 'galleries', id, depth: 0 })).photos ?? []).map((p) => p.image)
const switchOn = (on: boolean) =>
  payload.updateGlobal({ slug: 'feature-flags', data: { enabled: on ? ['bulkPhotoUpload'] : [] } })

describe('Adding many photos to a gallery', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })
  afterAll(async () => {
    await switchOn(false)
    await payload.delete({ collection: 'galleries', where: { title: { contains: tag } } })
    await payload.delete({ collection: 'events', where: { title: { contains: tag } } })
    // In batches: deleting over 100 at once is more than D1 takes.
    for (;;) {
      const { docs } = await payload.find({ collection: 'media', where: { alt: { equals: tag } }, limit: 50, depth: 0 })
      if (!docs.length) break
      await payload.delete({ collection: 'media', where: { id: { in: docs.map((d) => d.id) } } })
    }
  })

  it('adds to the end, keeps captions, and skips repeats, missing and team-only files', async () => {
    const [a, b, c, receipt] = [await photo(), await photo(), await photo(), await photo({ private: true })]
    const g = await payload.create({ collection: 'galleries', data: { title: `Small ${tag}`, photos: [{ image: a, caption: 'Peak time' }] } })
    expect(await addPhotosToGallery(payload, { galleryId: g.id, photoIds: [c, a, receipt, 999_999_999, b] })).toEqual({ ok: true, added: 2, total: 3 })
    expect(await imagesOf(g.id)).toEqual([a, c, b])
    expect((await payload.findByID({ collection: 'galleries', id: g.id, depth: 0 })).photos?.[0].caption).toBe('Peak time')
    // Sending it again after a dropped connection changes nothing.
    expect(await addPhotosToGallery(payload, { galleryId: g.id, photoIds: [c, b] })).toEqual({ ok: true, added: 0, total: 3 })
  })

  it('keeps photos someone else adds while it is checking the new ones', async () => {
    const [a, b] = [await photo(), await photo()]
    const g = await payload.create({ collection: 'galleries', data: { title: `Shared ${tag}` } })
    const realFind = payload.find.bind(payload)
    let interrupted = false
    const spy = vi.spyOn(payload, 'find').mockImplementation((async (args: Parameters<Payload['find']>[0]) => {
      const found = await realFind(args)
      // Once only: saving a gallery looks up its photos too.
      if (args.collection === 'media' && !interrupted) {
        interrupted = true
        await payload.update({ collection: 'galleries', id: g.id, data: { photos: [{ image: a }] } })
      }
      return found
    }) as Payload['find'])
    try {
      await addPhotosToGallery(payload, { galleryId: g.id, photoIds: [b] })
    } finally {
      spy.mockRestore()
    }
    expect(await imagesOf(g.id)).toEqual([a, b])
  })

  it('says so when the gallery is gone', async () => {
    expect(await addPhotosToGallery(payload, { galleryId: 999_999_999, photoIds: [1] })).toMatchObject({ ok: false })
  })

  // More than the 100 values D1 allows in one query.
  it('handles a whole night of photos, and visitors can see them all', { timeout: 120_000 }, async () => {
    const ids: number[] = []
    for (let i = 0; i < 130; i++) ids.push(await photo())
    const g = await payload.create({ collection: 'galleries', data: { title: `Big ${tag}` } })
    expect(await addPhotosToGallery(payload, { galleryId: g.id, photoIds: ids })).toEqual({ ok: true, added: 130, total: 130 })
    expect(await imagesOf(g.id)).toEqual(ids)
    const seen = await payload.findByID({ collection: 'galleries', id: g.id, depth: 1, overrideAccess: false })
    expect(seen.photos?.filter((p) => typeof p.image === 'object' && p.image?.url)).toHaveLength(130)
  })

  it('offers galleries newest night first, with the date and how full they are', async () => {
    const night = (title: string, date: string) =>
      payload.create({ collection: 'events', data: { title: `${title} ${tag}`, date, category: 'club-nights', _status: 'published' } })
    // Publishing a past event makes its gallery.
    await night('Older', '2026-03-07T06:00:00.000Z')
    await night('Newer', '2026-06-20T05:00:00.000Z')
    const { galleries } = await loadPhotoUploadOptions(payload)
    const mine = galleries.filter((g) => /^(Older|Newer)/.test(g.title) && g.title.includes(tag))
    expect(mine.map((g) => g.title)).toEqual([`Newer ${tag}`, `Older ${tag}`])
    expect(mine[0]).toMatchObject({ name: expect.stringContaining('2026'), photoCount: 0 })
  })

  it('is for admins only, and only while the feature is on', async () => {
    const g = await payload.create({ collection: 'galleries', data: { title: `Endpoint ${tag}` } })
    const id = await photo()
    const call = async (user: unknown, body: unknown = { gallery: g.id, photos: [id] }) =>
      (await galleryPhotosEndpoints[0].handler({ user, payload, json: async () => body } as unknown as PayloadRequest)).status
    const admin = { id: 1, role: 'admin' }
    await switchOn(false)
    expect(await call(admin)).toBe(404)
    await switchOn(true)
    expect(await call(null)).toBe(401)
    expect(await call({ id: 1, role: 'door' })).toBe(403)
    expect(await call(admin, { gallery: 'x', photos: [id] })).toBe(400)
    expect(await call(admin, { gallery: g.id, photos: [] })).toBe(400)
    expect(await imagesOf(g.id)).toEqual([])
    expect(await call(admin)).toBe(200)
    expect(await imagesOf(g.id)).toEqual([id])
  })
})
