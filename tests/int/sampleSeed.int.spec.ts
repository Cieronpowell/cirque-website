// @vitest-environment node
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { djSlug, venueSlug, hasSampleData, removeSampleData, seedSampleData } from '@/seed/sample'
import { SAMPLE_PREFIX, SAMPLE_VENUES, buildSampleData } from '@/seed/sample/data'
import { djSlug, hasSampleData, removeSampleData, seedSampleData } from '@/seed/sample'
import { SAMPLE_PREFIX, buildSampleData } from '@/seed/sample/data'

let payload: Payload
const tag = `int-sample-${Date.now()}`
const now = new Date()
const expected = buildSampleData(now)
const quiet = () => {}
const SLOW = 240_000

// Content that was there before the seed and must survive removing the samples.
const real = { eventSlug: `real-${tag}`, djSlug: `real-dj-${tag}`, merch: 'Big Top Tee', email: `${tag}@example.com` }
let hadAbout = false
let bookingFeeBefore: number | null | undefined
let heroBefore: unknown

// The real content in this test contains "sample-" too (in the tag), but never starts with it.
const startingWith = async (collection: 'events' | 'djs' | 'venues' | 'media' | 'orders' | 'subscribers', field: string) => {
const startingWith = async (collection: 'events' | 'djs' | 'media' | 'orders' | 'subscribers', field: string) => {
  const { docs } = await payload.find({
    collection,
    where: { [field]: { like: SAMPLE_PREFIX } },
    pagination: false,
    depth: 0,
    overrideAccess: true,
    ...(collection === 'events' ? { draft: true } : {}),
  })
  return docs.filter((d) => String((d as unknown as Record<string, unknown>)[field]).startsWith(SAMPLE_PREFIX)).length
}
const countSample = async () => ({
  events: await startingWith('events', 'slug'),
  djs: await startingWith('djs', 'slug'),
  venues: await startingWith('venues', 'slug'),
  media: await startingWith('media', 'filename'),
  orders: await startingWith('orders', 'buyerEmail'),
  subscribers: await startingWith('subscribers', 'email'),
  promos: (await payload.count({ collection: 'promo-codes', where: { code: { like: 'SAMPLE' } } })).totalDocs,
})

describe('Sample data seed', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    await removeSampleData(payload, { log: quiet })
    hadAbout = (await payload.count({ collection: 'pages', where: { slug: { equals: 'about' } } })).totalDocs > 0
    bookingFeeBefore = (await payload.findGlobal({ slug: 'ticketing-settings' })).bookingFee
    heroBefore = (await payload.findGlobal({ slug: 'site-settings', depth: 0 })).heroImage
    await payload.create({ collection: 'events', data: { title: `Real ${tag}`, slug: real.eventSlug, date: now.toISOString(), category: 'events', _status: 'published' } })
    await payload.create({ collection: 'djs', data: { name: `Real DJ ${tag}`, slug: real.djSlug } })
    if (!(await payload.count({ collection: 'merch', where: { name: { equals: real.merch } } })).totalDocs) {
      await payload.create({ collection: 'merch', data: { name: real.merch } })
    }
    await payload.create({ collection: 'subscribers', data: { email: real.email } })
    // A real code that happens to share a sample code's name.
    await payload.create({ collection: 'promo-codes', data: { code: 'SAMPLEGUEST', discountType: 'fixed', amount: 5 } })
  }, SLOW)

  afterAll(async () => {
    await removeSampleData(payload, { log: quiet })
    await payload.delete({ collection: 'events', where: { slug: { equals: real.eventSlug } } })
    await payload.delete({ collection: 'galleries', where: { title: { contains: tag } } })
    await payload.delete({ collection: 'djs', where: { slug: { equals: real.djSlug } } })
    await payload.delete({ collection: 'subscribers', where: { email: { equals: real.email } } })
    await payload.delete({ collection: 'promo-codes', where: { code: { equals: 'SAMPLEGUEST' } } })
    if (!hadAbout) await payload.delete({ collection: 'pages', where: { slug: { equals: 'about' } } })
    await payload.updateGlobal({ slug: 'ticketing-settings', data: { bookingFee: bookingFeeBefore ?? 0 } })
    await payload.updateGlobal({ slug: 'site-settings', data: { heroImage: (heroBefore as number) ?? null } })
  }, SLOW)

  it('adds DJs, events, photos, galleries, sales and signups', async () => {
    expect(await seedSampleData(payload, { now, log: quiet })).toBe(true)
    const counts = await countSample()
    expect(counts).toEqual({
      events: expected.events.length,
      djs: expected.djs.length,
      venues: SAMPLE_VENUES.length,
      media: expected.images.length,
      orders: expected.orders.length,
      subscribers: expected.subscribers.length,
      promos: 2,
    })
    const tickets = await payload.count({ collection: 'tickets', where: { 'order.buyerEmail': { like: 'sample-' } }, overrideAccess: true })
    expect(tickets.totalDocs).toBe(expected.orders.reduce((n, o) => n + o.tickets.length, 0))
  }, SLOW)

  it('fills galleries for past events and tags DJs in photos', async () => {
    const newest = expected.galleries[0]
    const event = (await payload.find({ collection: 'events', where: { slug: { equals: newest.eventSlug } } })).docs[0]
    const gallery = (await payload.find({ collection: 'galleries', where: { event: { equals: event.id } }, depth: 0 })).docs[0]
    expect(gallery.photos).toHaveLength(newest.photos.length)

    const dj = (await payload.find({ collection: 'djs', where: { slug: { equals: djSlug('ringmaster') } }, depth: 0 })).docs[0]
    expect(dj.photo).toBeTruthy()
    const tagged = await payload.count({ collection: 'media', where: { djs: { contains: dj.id } } })
    expect(tagged.totalDocs).toBeGreaterThan(1)
  })

  it('links events to their sample venue', async () => {
    const sample = expected.events.find((e) => SAMPLE_VENUES.some((v) => v.name === e.venue))!
    const event = (await payload.find({ collection: 'events', where: { slug: { equals: sample.slug } }, depth: 1, draft: true })).docs[0]
    expect(event.venue).toMatchObject({ name: sample.venue, slug: venueSlug(sample.venue) })
  })

  it('keeps the draft event off the public site', async () => {
    const hidden = await payload.find({ collection: 'events', where: { slug: { equals: 'sample-secret-draft' } }, overrideAccess: false })
    expect(hidden.totalDocs).toBe(0)
  })

  it('does nothing the second time', async () => {
    expect(await hasSampleData(payload)).toBe(true)
    expect(await seedSampleData(payload, { now, log: quiet })).toBe(false)
    expect((await countSample()).events).toBe(expected.events.length)
  })

  it('removes every sample and keeps real content', async () => {
    await removeSampleData(payload, { log: quiet })
    expect(await countSample()).toEqual({ events: 0, djs: 0, venues: 0, media: 0, orders: 0, subscribers: 0, promos: 0 })
    // Only the real SAMPLEGUEST code is left.
    expect(await countSample()).toEqual({ events: 0, djs: 0, media: 0, orders: 0, subscribers: 0, promos: 1 })
    expect((await payload.count({ collection: 'events', where: { slug: { equals: real.eventSlug } } })).totalDocs).toBe(1)
    expect((await payload.count({ collection: 'djs', where: { slug: { equals: real.djSlug } } })).totalDocs).toBe(1)
    expect((await payload.count({ collection: 'merch', where: { name: { equals: real.merch } } })).totalDocs).toBe(1)
    expect((await payload.count({ collection: 'subscribers', where: { email: { equals: real.email } } })).totalDocs).toBe(1)
    expect((await payload.findGlobal({ slug: 'site-settings', depth: 0 })).heroImage ?? null).toBe((heroBefore as number) ?? null)
  }, SLOW)
})
