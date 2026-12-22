// @vitest-environment node
import { getPayload, handleEndpoints, type Payload } from 'payload'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { getPlatformProxy } from 'wrangler'

import config from '@/payload.config'
import { bigPhoto } from '../helpers/bigPhoto'

let payload: Payload
let photo: Buffer
const tag = `img-${Date.now()}`

const switchFeature = (on: boolean) => payload.updateGlobal({ slug: 'feature-flags', data: { enabled: on ? ['shrinkPhotos'] : [] } })

const upload = (name: string, data: Buffer, mimetype: string) =>
  payload.create({ collection: 'media', data: { alt: `${name} ${tag}` }, file: { data, mimetype, name: `${tag}-${name}`, size: data.length } })

/** The local image bucket, opened a second time to look at what is really stored. */
let local: Awaited<ReturnType<typeof getPlatformProxy<CloudflareEnv>>>
const bucket = () => local.env.R2

/** What a visitor gets from the site. */
const get = (url: string) => handleEndpoints({ config, request: new Request(`http://localhost:3000${url}`) })
const bytes = async (url: string) => Buffer.from(await (await get(url)).arrayBuffer())

describe('shrinking uploaded photos', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    photo = await bigPhoto()
    await switchFeature(true)
    local = await getPlatformProxy<CloudflareEnv>({ environment: process.env.CLOUDFLARE_ENV })
  })
  afterAll(async () => {
    await payload.delete({ collection: 'media', where: { alt: { contains: tag } } })
    await switchFeature(false)
    await local.dispose()
  })

  it('stores a phone photo as a much smaller WebP, the right way up, without its location', async () => {
    const doc = await upload('crowd.JPG', photo, 'image/jpeg')
    expect(doc.filename).toMatch(new RegExp(`^${tag}-crowd-[0-9a-f]{8}\\.webp$`))
    expect(doc).toMatchObject({ mimeType: 'image/webp', width: 1920, height: 2560 })
    const stored = await bytes(doc.url!)
    expect(stored.length).toBe(doc.filesize)
    expect(stored.length).toBeLessThan(photo.length / 3)
    const meta = await sharp(stored).metadata()
    expect(meta).toMatchObject({ format: 'webp', width: 1920, height: 2560 })
    expect(meta.exif).toBeUndefined()
  })

  it('makes smaller copies that visitors can open and browsers can keep', async () => {
    const doc = await upload('sizes.jpg', photo, 'image/jpeg')
    expect(doc.sizes).toMatchObject({ small: { width: 480, height: 640 }, medium: { width: 960, height: 1280 }, large: { width: 1600 } })
    for (const size of [doc.sizes!.small!, doc.sizes!.medium!, doc.sizes!.large!]) {
      const res = await get(size.url!)
      expect(res.status).toBe(200)
      expect(res.headers.get('Cache-Control')).toBe('public, max-age=86400')
      expect(await sharp(Buffer.from(await res.arrayBuffer())).metadata()).toMatchObject({ format: 'webp', width: size.width, height: size.height })
    }
    expect(doc.sizes!.small!.filesize!).toBeLessThan(doc.filesize! / 5)
  })

  it('keeps the smaller copies of a team-only photo private too', async () => {
    const doc = await upload('receipt.jpg', photo, 'image/jpeg')
    await payload.update({ collection: 'media', id: doc.id, data: { private: true } })
    expect((await get(doc.url!)).status).toBe(403)
    expect((await get(doc.sizes!.small!.url!)).status).toBe(403)
  })

  it('keeps the copies when only the description changes, and swaps them when the photo is replaced', async () => {
    const doc = await upload('replace.jpg', photo, 'image/jpeg')
    const edited = await payload.update({ collection: 'media', id: doc.id, data: { alt: `edited ${tag}` } })
    expect(edited.sizes!.small!.filename).toBe(doc.sizes!.small!.filename)

    const tiny = await sharp({ create: { width: 300, height: 200, channels: 3, background: '#833' } }).png().toBuffer()
    const swapped = await payload.update({
      collection: 'media',
      id: doc.id,
      data: {},
      file: { data: tiny, mimetype: 'image/png', name: `${tag}-tiny.png`, size: tiny.length },
    })
    expect(swapped.width).toBe(300)
    expect(swapped.sizes?.small?.filename ?? null).toBeNull()
    // The replaced photo and its copies no longer take up space.
    const R2 = bucket()
    expect(await R2.head(doc.filename!)).toBeNull()
    expect(await R2.head(doc.sizes!.small!.filename!)).toBeNull()
  })

  it('never gives a new photo an old address, which browsers may have kept', async () => {
    const seen = new Set<string>()
    const doc = await upload('same.jpg', photo, 'image/jpeg')
    seen.add(doc.url!)
    for (let i = 0; i < 2; i++) {
      const file = { data: photo, mimetype: 'image/jpeg', name: `${tag}-same.jpg`, size: photo.length }
      seen.add((await payload.update({ collection: 'media', id: doc.id, data: {}, file })).url!)
    }
    expect(seen.size).toBe(3)
  })

  it('deletes the copies with the photo', async () => {
    const doc = await upload('gone.jpg', photo, 'image/jpeg')
    const R2 = bucket()
    expect(await R2.head(doc.sizes!.large!.filename!)).not.toBeNull()
    await payload.delete({ collection: 'media', id: doc.id })
    for (const name of [doc.filename!, doc.sizes!.small!.filename!, doc.sizes!.medium!.filename!, doc.sizes!.large!.filename!]) {
      expect(await R2.head(name)).toBeNull()
    }
  })

  it('strips the location from a small photo even when that makes the file bigger', async () => {
    const noise = { type: 'gaussian', mean: 120, sigma: 40 } as const
    const small = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#833', noise } })
      .jpeg({ quality: 10 })
      .withExif({ IFD3: { GPSLatitude: '50/1 6/1 0/1' } })
      .toBuffer()
    const doc = await upload('small.jpg', small, 'image/jpeg')
    expect(doc.filesize!).toBeGreaterThan(small.length)
    expect((await sharp(await bytes(doc.url!)).metadata()).exif).toBeUndefined()
  })

  it('leaves GIFs and other files exactly as uploaded', async () => {
    const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64')
    const doc = await upload('dance.gif', gif, 'image/gif')
    expect(doc).toMatchObject({ mimeType: 'image/gif', filesize: gif.length })
    expect(await bytes(doc.url!)).toEqual(gif)
  })

  it('still accepts a photo it cannot read, as it was uploaded', async () => {
    // Right start for a JPEG, but cut off.
    const broken = photo.subarray(0, 2000)
    const doc = await upload('broken.jpg', broken, 'image/jpeg')
    expect(doc).toMatchObject({ filename: `${tag}-broken.jpg`, filesize: 2000 })
  })

  it('stores photos as uploaded while switched off, and keeps showing ones already shrunk', async () => {
    const before = await upload('before.jpg', photo, 'image/jpeg')
    await switchFeature(false)
    try {
      const doc = await upload('off.jpg', photo, 'image/jpeg')
      expect(doc).toMatchObject({ filename: `${tag}-off.jpg`, mimeType: 'image/jpeg', filesize: photo.length })
      expect(doc.sizes?.small?.filename ?? null).toBeNull()
      expect((await get(doc.url!)).headers.get('Cache-Control')).toBeNull()
      expect((await get(before.sizes!.small!.url!)).status).toBe(200)
    } finally {
      await switchFeature(true)
    }
  })
})
