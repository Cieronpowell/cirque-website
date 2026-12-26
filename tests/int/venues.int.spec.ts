// @vitest-environment node
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'

let payload: Payload
const tag = `int-venue-${Date.now()}`
const soon = () => new Date(Date.now() + 86_400_000).toISOString()

describe('Venues collection', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })

  afterAll(async () => {
    await payload.delete({ collection: 'events', where: { title: { contains: tag } } })
    await payload.delete({ collection: 'venues', where: { name: { contains: tag } } })
    await payload.delete({ collection: 'users', where: { email: { contains: tag } } })
  })

  it('generates a unique slug from the venue name', async () => {
    const a = await payload.create({ collection: 'venues', data: { name: `Hall ${tag}` } })
    const b = await payload.create({ collection: 'venues', data: { name: `Hall ${tag}` } })
    expect(a.slug).toBe(`hall-${tag}`)
    expect(b.slug).toBe(`hall-${tag}-2`)
    expect(a.city).toBe('Whistler, BC')
  })

  it('rejects a map link that is not a web address', async () => {
    await expect(
      payload.create({ collection: 'venues', data: { name: `Bad ${tag}`, mapUrl: 'javascript:alert(1)' } }),
    ).rejects.toThrow(/map/i)
  })

  it('is public, except the team notes, and only admins can change it', async () => {
    const venue = await payload.create({
      collection: 'venues',
      data: { name: `Club ${tag}`, capacity: 300, teamNotes: { contact: 'Manager 604-555-0100', curfew: '2am' } },
    })
    const anon = await payload.findByID({ collection: 'venues', id: venue.id, overrideAccess: false })
    expect(anon.name).toBe(`Club ${tag}`)
    expect(anon.capacity).toBe(300)
    expect(anon.teamNotes?.contact).toBeUndefined()
    expect(JSON.stringify(anon)).not.toContain('604-555-0100')

    const door = await payload.create({
      collection: 'users',
      data: { email: `door-${tag}@example.com`, password: 'door-pass-123', role: 'door' },
    })
    const atTheDoor = await payload.findByID({ collection: 'venues', id: venue.id, overrideAccess: false, user: door })
    expect(atTheDoor.teamNotes?.contact).toBeUndefined()
    const admin = await payload.findByID({ collection: 'venues', id: venue.id, overrideAccess: false, user: { ...door, role: 'admin' } })
    expect(admin.teamNotes?.contact).toBe('Manager 604-555-0100')
    await expect(
      payload.update({ collection: 'venues', id: venue.id, data: { name: 'Hacked' }, overrideAccess: false, user: door }),
    ).rejects.toThrow()
    await expect(
      payload.update({ collection: 'venues', id: venue.id, data: { name: 'Hacked' }, overrideAccess: false }),
    ).rejects.toThrow()
  })

  it('links events to a venue and lists them under "Events here"', async () => {
    const venue = await payload.create({ collection: 'venues', data: { name: `Room ${tag}`, city: 'Pemberton' } })
    const event = await payload.create({
      collection: 'events',
      data: { title: `Night ${tag}`, date: soon(), category: 'club-nights', venue: venue.id, _status: 'published' },
      depth: 1,
    })
    expect(event.venue).toMatchObject({ id: venue.id, name: `Room ${tag}`, city: 'Pemberton' })

    const withEvents = await payload.findByID({ collection: 'venues', id: venue.id, depth: 0 })
    expect(withEvents.events?.docs).toEqual([event.id])

    const atVenue = await payload.find({ collection: 'events', where: { venue: { equals: venue.id } }, depth: 0 })
    expect(atVenue.docs.map((e) => e.id)).toEqual([event.id])
  })

  it('keeps the event when its venue is deleted, just without a venue', async () => {
    const venue = await payload.create({ collection: 'venues', data: { name: `Gone ${tag}` } })
    const event = await payload.create({
      collection: 'events',
      data: { title: `Orphan ${tag}`, date: soon(), category: 'events', venue: venue.id, _status: 'published' },
    })
    await payload.delete({ collection: 'venues', id: venue.id })
    const after = await payload.findByID({ collection: 'events', id: event.id, depth: 0 })
    expect(after.venue ?? null).toBeNull()
  })
})
