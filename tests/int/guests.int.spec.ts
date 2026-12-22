// @vitest-environment node
import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import { loadEventOverview } from '@/lib/admin/eventOverview'
import { addGuests, checkInGuest } from '@/lib/ticketing/guests'

let payload: Payload
let adminToken = ''
let doorToken = ''
let door: { id: number }
let night: { id: number }
let otherNight: { id: number }
const tag = `guest-${Date.now()}`

/** A real REST request, through the same handler the site uses. */
const api = async (path: string, token?: string, body?: unknown) =>
  handleEndpoints({
    config,
    request: new Request(`http://localhost:3000/api${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'content-type': 'application/json', ...(token ? { Authorization: `JWT ${token}` } : {}) },
    }),
  })

const switchGuestList = (on: boolean) =>
  payload.updateGlobal({ slug: 'feature-flags', data: { enabled: on ? ['guestList'] : [] } })
const makeEvent = (title: string) =>
  payload.create({
    collection: 'events',
    data: { title: `${title} ${tag}`, date: new Date(Date.now() + 864e5).toISOString(), category: 'events', _status: 'published' },
  })
const makeGuest = (name: string, plusOnes = 0) =>
  payload.create({ collection: 'guests', data: { event: night.id, name: `${name} ${tag}`, plusOnes } })
const arrived = async (id: number) => (await payload.findByID({ collection: 'guests', id })).arrived

describe('guest list', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    for (const role of ['admin', 'door'] as const) {
      const login = { email: `${role}-${tag}@example.com`, password: 'a-long-pass-1' }
      const user = await payload.create({ collection: 'users', data: { ...login, role } })
      const { token } = await payload.login({ collection: 'users', data: login })
      if (role === 'admin') adminToken = token!
      else {
        doorToken = token!
        door = user
      }
    }
    await switchGuestList(true)
    night = await makeEvent('Night')
    otherNight = await makeEvent('Other')
  })
  afterAll(async () => {
    await switchGuestList(false)
    await payload.delete({ collection: 'guests', where: { event: { in: [night.id, otherNight.id] } } })
    await payload.delete({ collection: 'events', where: { title: { contains: tag } } })
    await payload.delete({ collection: 'users', where: { email: { contains: tag } } })
  })

  it('adds a pasted list once, and nothing at all if a line is wrong', async () => {
    const path = `/guest-list/${otherNight.id}/add`
    const bad = await api(path, adminToken, { names: 'Fine\n+3' })
    expect(bad.status).toBe(400)
    const count = () => payload.count({ collection: 'guests', where: { event: { equals: otherNight.id } } })
    expect((await count()).totalDocs).toBe(0)

    const res = await api(path, adminToken, { names: 'Sam Lee\nAlex Roy +2, photographer' })
    expect(await res.json()).toEqual({ ok: true, added: 2, skipped: [] })
    expect(await (await api(path, adminToken, { names: 'sam lee' })).json()).toEqual({ ok: true, added: 0, skipped: ['sam lee'] })
    expect((await loadEventOverview(payload, otherNight.id))!.guests).toEqual({ entries: 2, people: 4, arrived: 0 })
  })

  it('refuses an empty list, a missing event and odd requests', async () => {
    expect(await addGuests(payload, otherNight.id, ' \n ')).toMatchObject({ ok: false, status: 400 })
    expect(await addGuests(payload, 999_999_999, 'Sam')).toMatchObject({ ok: false, status: 404 })
    expect(await addGuests(payload, 'abc', 'Sam')).toMatchObject({ ok: false, status: 404 })
    expect((await api(`/guest-list/${otherNight.id}/add`, adminToken, { names: ['Sam'] })).status).toBe(400)
  })

  it('says how far it got when saving fails, and finishes on a second try', async () => {
    const create = payload.create.bind(payload)
    const spy = vi.spyOn(payload, 'create').mockImplementation(((args: Parameters<typeof create>[0]) =>
      (args.data as { name?: string }).name === 'Partial B' ? Promise.reject(new Error('D1 hiccup')) : create(args)) as never)
    const list = 'Partial A\nPartial B\nPartial C'
    const res = await addGuests(payload, otherNight.id, list)
    spy.mockRestore()
    expect(res).toMatchObject({ ok: false, status: 500, error: expect.stringContaining('Only 1 of 3 guests were added') })
    expect(await addGuests(payload, otherNight.id, list)).toEqual({ ok: true, added: 2, skipped: ['Partial A'] })
  })

  it('keeps names away from visitors and door logins', async () => {
    const guest = await makeGuest('Private')
    for (const token of [undefined, doorToken]) {
      expect((await api('/guests', token)).status).toBe(403)
      expect((await api(`/guests/${guest.id}`, token)).status).toBe(403)
      // The event itself is public: the list must not come along with it.
      const event = await api(`/events/${night.id}?depth=2`, token)
      expect(event.status).toBe(200)
      expect(await event.text()).not.toContain('Private')
      expect((await api(`/guest-list/${night.id}/add`, token, { names: 'Me' })).status).toBe(token ? 403 : 401)
    }
    expect((await api('/door/guest-check-in', undefined, { guestId: guest.id, eventId: night.id })).status).toBe(401)
    expect(await arrived(guest.id)).toBe(0)
  })

  it('lets door staff check a group in as it arrives, and no more than the group', async () => {
    const guest = await makeGuest('Group', 2)
    const letIn = async (count?: number) =>
      (await api('/door/guest-check-in', doorToken, { guestId: guest.id, eventId: night.id, count })).json()
    expect(await letIn()).toMatchObject({ result: 'ok', arrived: 1, message: expect.stringContaining('1 of 3 in') })
    expect(await letIn(3)).toMatchObject({ result: 'already', message: expect.stringContaining('Only 2 left') })
    expect(await letIn(2)).toMatchObject({ result: 'ok', arrived: 3 })
    expect(await letIn()).toMatchObject({ result: 'already', message: expect.stringContaining('All 3 already in') })
    const saved = await payload.findByID({ collection: 'guests', id: guest.id, depth: 0 })
    expect(saved).toMatchObject({ arrived: 3, checkedInBy: door.id })
    expect(saved.checkedInAt).toBeTruthy()
  })

  it('finds guests by name or note in the door search, for that night only', async () => {
    await payload.create({ collection: 'guests', data: { event: night.id, name: `Zed ${tag}`, plusOnes: 1, note: 'with DJ Quill' } })
    const search = async (query: string, eventId = night.id) => {
      const res = await api('/door/search', doorToken, { query, eventId })
      return (await res.json()) as { guests: { name: string }[]; tickets: unknown[] }
    }
    const found = await search('zed')
    expect(found.guests).toEqual([{ id: expect.any(String), name: `Zed ${tag}`, note: 'with DJ Quill', size: 2, arrived: 0 }])
    expect(found.tickets).toEqual([])
    expect((await search('quill')).guests).toHaveLength(1)
    expect((await search('zed', otherNight.id)).guests).toEqual([])
  })

  it('lets a single guest in once when two phones tap together', async () => {
    const guest = await makeGuest('Race')
    const tap = () => checkInGuest(payload, { guestId: guest.id, eventId: night.id, count: 1, user: door })
    const results = (await Promise.all([tap(), tap(), tap()])).map((r) => r.result).sort()
    expect(results).toEqual(['already', 'already', 'ok'])
    expect(await arrived(guest.id)).toBe(1)
  })

  it('refuses a guest of another night, and bad counts', async () => {
    const guest = await makeGuest('Wrong night')
    const go = (over: object) => checkInGuest(payload, { guestId: guest.id, eventId: night.id, count: 1, user: door, ...over })
    expect(await go({ eventId: otherNight.id })).toMatchObject({ result: 'invalid' })
    for (const count of [0, -1, 1.5, NaN]) expect(await go({ count })).toMatchObject({ result: 'invalid' })
    expect(await go({ guestId: NaN })).toMatchObject({ result: 'invalid' })
    expect(await arrived(guest.id)).toBe(0)
  })

  it('is out of reach everywhere while the feature is off', async () => {
    const guest = await makeGuest('Hidden')
    const eventFor = async () => (await (await api(`/events/${night.id}?depth=0`, adminToken)).json()) as { guests?: unknown }
    expect((await eventFor()).guests).toBeTruthy()
    await switchGuestList(false)
    try {
      expect((await api('/guests', adminToken)).status).toBe(403)
      expect((await eventFor()).guests).toBeUndefined()
      expect((await api(`/guest-list/${night.id}/add`, adminToken, { names: 'New' })).status).toBe(404)
      expect((await api('/door/guest-check-in', doorToken, { guestId: guest.id, eventId: night.id })).status).toBe(404)
      expect((await api('/door/search', doorToken, { query: 'hidden', eventId: night.id })).status).toBe(404)
      // The ticket search shares the endpoint, and must not find guests.
      await payload.updateGlobal({ slug: 'feature-flags', data: { enabled: ['doorLookup'] } })
      const found = (await (await api('/door/search', doorToken, { query: 'hidden', eventId: night.id })).json()) as { guests: unknown[] }
      expect(found.guests).toEqual([])
      expect((await loadEventOverview(payload, night.id))!.guests).toBeNull()
      expect(await arrived(guest.id)).toBe(0)
    } finally {
      await switchGuestList(true)
    }
  })

  it('stops an admin saving more arrivals than the entry allows', async () => {
    const guest = await makeGuest('Fix', 1)
    await expect(payload.update({ collection: 'guests', id: guest.id, data: { arrived: 3 } })).rejects.toThrow()
    expect((await payload.update({ collection: 'guests', id: guest.id, data: { arrived: 2 } })).arrived).toBe(2)
  })
})
