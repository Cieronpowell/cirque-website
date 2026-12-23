// @vitest-environment node
import { getPayload, type Payload } from 'payload'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { getEventBySlug } from '@/lib/data'
import { previewImage } from '@/lib/linkPreview'
import config from '@/payload.config'

let payload: Payload
const tag = `int-preview-${Date.now()}`

describe('the picture on a shared event link', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const data = await sharp({ create: { width: 40, height: 50, channels: 3, background: '#833' } }).jpeg().toBuffer()
    for (const [name, isPrivate] of [['open', false], ['team', true]] as const) {
      const poster = await payload.create({
        collection: 'media',
        data: { alt: `${tag} ${name}`, private: isPrivate },
        file: { data, mimetype: 'image/jpeg', name: `${tag}-${name}.jpg`, size: data.length },
      })
      await payload.create({
        collection: 'events',
        data: { title: `${tag} ${name}`, date: new Date(Date.now() + 36e5).toISOString(), category: 'events', image: poster.id, _status: 'published' },
      })
    }
  })
  afterAll(async () => {
    await payload.delete({ collection: 'events', where: { title: { contains: tag } } })
    await payload.delete({ collection: 'media', where: { alt: { contains: tag } } })
  })

  it('is its poster, but never a team-only file', async () => {
    const open = await getEventBySlug(`${tag}-open`)
    expect(previewImage(open!.image, 'x')?.url).toContain(`${tag}-open`)
    const team = await getEventBySlug(`${tag}-team`)
    expect(team).not.toBeNull()
    expect(previewImage(team!.image, 'x')).toBeNull()
  })
})
