// @vitest-environment node
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { addSubscriber } from '@/lib/subscribe'
import { pastWhere, upcomingWhere } from '@/lib/eventQueries'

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

  it('gives repeat titles their own slug instead of failing', async () => {
    const make = () =>
      payload.create({
        collection: 'events',
        data: { title: `Repeat ${tag}`, date: new Date().toISOString(), category: 'club-nights', _status: 'published' },
      })
    const a = await make()
    const b = await make()
    expect(a.slug).toBe(`repeat-${tag}`)
    expect(b.slug).toBe(`repeat-${tag}-2`)

    // Saving an existing event keeps its own slug.
    const again = await payload.update({ collection: 'events', id: a.id, data: { summary: 'x' } })
    expect(again.slug).toBe(`repeat-${tag}`)
  })

  it('rejects an end date before the start and a non-web ticket link', async () => {
    const base = { title: `Bad ${tag}`, category: 'events' as const, _status: 'published' as const }
    await expect(
      payload.create({ collection: 'events', data: { ...base, date: '2027-01-02T00:00:00Z', endDate: '2027-01-01T00:00:00Z' } }),
    ).rejects.toThrow(/end/i)
    await expect(
      payload.create({ collection: 'events', data: { ...base, date: '2027-01-02T00:00:00Z', ticketUrl: 'javascript:alert(1)' } }),
    ).rejects.toThrow(/ticket/i)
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

    // Asking for drafts explicitly doesn't help an anonymous visitor either.
    const draftQuery = await payload.find({
      collection: 'events',
      where: { title: { equals: `Draft ${tag}` } },
      draft: true,
      overrideAccess: false,
    })
    expect(draftQuery.totalDocs).toBe(0)

    // Nor does reading the version history.
    await expect(
      payload.findVersions({ collection: 'events', overrideAccess: false }),
    ).rejects.toThrow()
  })

  it('does not leak unpublished edits of a published event', async () => {
    const e = await payload.create({
      collection: 'events',
      data: { title: `Live ${tag}`, date: new Date().toISOString(), category: 'events', _status: 'published' },
    })
    await payload.update({
      collection: 'events',
      id: e.id,
      data: { title: `Live ${tag} SECRET` },
      draft: true,
    })
    const asDraft = await payload.find({
      collection: 'events',
      where: { id: { equals: e.id } },
      draft: true,
      overrideAccess: false,
    })
    expect(JSON.stringify(asDraft.docs)).not.toContain('SECRET')

    const published = await payload.find({
      collection: 'events',
      where: { id: { equals: e.id } },
      overrideAccess: false,
    })
    expect(published.docs[0]?.title).toBe(`Live ${tag}`)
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

describe('Upcoming and past events', () => {
  const tag2 = `int-cutoff-${Date.now()}`
  const now = new Date()
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString()

  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const make = (title: string, date: string, endDate?: string) =>
      payload.create({
        collection: 'events',
        data: { title: `${title} ${tag2}`, date, endDate, category: 'events', _status: 'published' },
      })
    await make('Started2hAgo', hoursAgo(2))
    await make('Started10hAgo', hoursAgo(10))
    await make('FestivalStillOn', hoursAgo(48), hoursAgo(-24))
  })

  afterAll(async () => {
    await payload.delete({ collection: 'events', where: { title: { contains: tag2 } } })
  })

  const titles = async (where: object) => {
    const res = await payload.find({
      collection: 'events',
      where: { and: [{ title: { contains: tag2 } }, where as never] },
      overrideAccess: false,
    })
    return res.docs.map((d) => d.title.split(' ')[0]).sort()
  }

  it('splits events into upcoming and past with no overlap', async () => {
    expect(await titles(upcomingWhere(now))).toEqual(['FestivalStillOn', 'Started2hAgo'])
    expect(await titles(pastWhere(now))).toEqual(['Started10hAgo'])
  })
})
