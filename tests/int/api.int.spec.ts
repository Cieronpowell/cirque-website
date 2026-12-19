import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { addSubscriber } from '@/lib/subscribe'

let payload: Payload
const tag = `int-${Date.now()}`

describe('CMS collections', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })

  afterAll(async () => {
    await payload.delete({ collection: 'events', where: { title: { contains: tag } } })
    await payload.delete({ collection: 'subscribers', where: { email: { contains: tag } } })
  })

  it('generates an event slug from its title', async () => {
    const e = await payload.create({
      collection: 'events',
      data: { title: `Slug Test ${tag}`, date: new Date().toISOString(), category: 'events', _status: 'published' },
    })
    expect(e.slug).toBe(`slug-test-${tag}`)
  })

  it('hides draft events from the public', async () => {
    await payload.create({
      collection: 'events',
      data: { title: `Draft ${tag}`, date: new Date().toISOString(), category: 'festival', _status: 'draft' },
      draft: true,
    })
    const publicView = await payload.find({
      collection: 'events',
      where: { title: { equals: `Draft ${tag}` } },
      overrideAccess: false,
    })
    expect(publicView.totalDocs).toBe(0)

    const adminView = await payload.find({
      collection: 'events',
      where: { title: { equals: `Draft ${tag}` } },
      draft: true,
    })
    expect(adminView.totalDocs).toBe(1)
  })

  it('keeps signups private and stores each email once', async () => {
    const email = `${tag}@example.com`
    await addSubscriber(payload, { email })
    await addSubscriber(payload, { email: email.toUpperCase() })

    const stored = await payload.find({ collection: 'subscribers', where: { email: { equals: email } } })
    expect(stored.totalDocs).toBe(1)

    await expect(
      payload.find({ collection: 'subscribers', overrideAccess: false }),
    ).rejects.toThrow()
    await expect(
      payload.create({ collection: 'subscribers', data: { email: `x${email}` }, overrideAccess: false }),
    ).rejects.toThrow()
  })

  it('serves site settings to the public', async () => {
    const s = await payload.findGlobal({ slug: 'site-settings', overrideAccess: false })
    expect(s).toBeDefined()
  })
})
