// @vitest-environment node
import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { POST } from '@/app/(frontend)/tickets/camera/[code]/shots/route'
import config from '@/payload.config'
import type { Event, Ticket } from '@/payload-types'
import { MAX_SHOT_BYTES, SHOTS_PER_ROLL } from '@/lib/camera/rules'
import { countShots, developedShots, findCamera, saveShot, sharedShots } from '@/lib/camera/service'
import { newAccessToken, newOrderNumber, newTicketCode } from '@/lib/ticketing/codes'

let payload: Payload
let adminToken = ''
let tier = 0
let order = 0
let night: Event
const tag = `shot-${Date.now()}`
// A real 1x1 JPEG.
const JPEG = new Uint8Array(
  Buffer.from(
    '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=/9k=',
    'base64',
  ),
)
const jpeg = Uint8Array.from([...JPEG.slice(0, JPEG.length), 0xff, 0xd9])
const starts = new Date(Date.now() + 1800_000)
const nextWeek = new Date(Date.now() + 7 * 864e5)

const switchCamera = (on: boolean) => payload.updateGlobal({ slug: 'feature-flags', data: { enabled: on ? ['nightCamera'] : [] } })
const makeTicket = (status: Ticket['status'] = 'valid') =>
  payload.create({ collection: 'tickets', data: { code: newTicketCode(), event: night.id, tier, order, status } })
const snap = (ticket: Ticket, over: { key?: unknown; data?: Uint8Array; now?: Date } = {}) =>
  saveShot(payload, ticket.code, over.key ?? crypto.randomUUID(), over.data ?? jpeg, over.now)
/** Opens a file's address the way a browser would. */
const openFile = (url: string, token?: string) =>
  handleEndpoints({ config, request: new Request(new URL(url, 'http://localhost:3000'), token ? { headers: { Authorization: `JWT ${token}` } } : {}) })
const withCode = (url: string, code: string) => `${url}${url.includes('?') ? '&' : '?'}ticket=${code}`

describe('night camera', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    await switchCamera(true)
    const admin = { email: `${tag}@example.com`, password: 'a-long-pass-1' }
    await payload.create({ collection: 'users', data: { ...admin, role: 'admin' } })
    adminToken = (await payload.login({ collection: 'users', data: admin })).token!
    night = await payload.create({
      collection: 'events',
      data: { title: tag, date: starts.toISOString(), category: 'events', _status: 'published' },
    })
    tier = (await payload.create({ collection: 'ticket-tiers', data: { event: night.id, name: tag, price: 1, capacity: 50 } })).id
    order = (
      await payload.create({
        collection: 'orders',
        data: { orderNumber: newOrderNumber(), accessToken: newAccessToken(), status: 'paid', event: night.id, buyerName: tag, buyerEmail: admin.email },
      })
    ).id
  })
  afterAll(async () => {
    await switchCamera(false)
    const event = { equals: night.id }
    await payload.delete({ collection: 'shots', where: { event } })
    await payload.delete({ collection: 'tickets', where: { event } })
    await payload.delete({ collection: 'orders', where: { event } })
    await payload.delete({ collection: 'ticket-tiers', where: { event } })
    await payload.delete({ collection: 'events', id: night.id })
    await payload.delete({ collection: 'users', where: { email: { contains: tag } } })
  })

  it('gives every ticket one roll, even with two phones shooting at once', async () => {
    const ticket = await makeTicket()
    for (let i = 1; i < SHOTS_PER_ROLL; i++) expect(await snap(ticket)).toEqual({ ok: true, taken: i })
    const last = await Promise.all([snap(ticket), snap(ticket), snap(ticket)])
    expect(last.filter((r) => r.ok)).toHaveLength(1)
    expect(await countShots(payload, ticket.id)).toBe(SHOTS_PER_ROLL)
    expect(await snap(ticket)).toMatchObject({ ok: false, status: 409 })
    expect(await snap(await makeTicket())).toEqual({ ok: true, taken: 1 })
  })

  it('counts a photo once however often it is sent', async () => {
    const ticket = await makeTicket()
    const key = crypto.randomUUID()
    const sent = await Promise.all([snap(ticket, { key }), snap(ticket, { key })])
    expect(sent.every((r) => r.ok)).toBe(true)
    expect(await snap(ticket, { key })).toEqual({ ok: true, taken: 1 })
    // Another ticket's photo with the same key is its own photo.
    expect(await snap(await makeTicket(), { key })).toEqual({ ok: true, taken: 1 })
  })

  it('only takes real photos, on live tickets, during the event', async () => {
    const ticket = await makeTicket()
    expect(await snap(ticket, { data: new TextEncoder().encode('<script>'.repeat(50)) })).toMatchObject({ status: 400 })
    expect(await snap(ticket, { key: 'x' })).toMatchObject({ status: 400 })
    expect(await snap(ticket, { now: new Date(starts.getTime() - 2 * 3600_000) })).toMatchObject({ status: 410 })
    expect(await snap(ticket, { now: nextWeek })).toMatchObject({ status: 410 })
    for (const status of ['held', 'void'] as const) expect(await snap(await makeTicket(status))).toMatchObject({ status: 404 })
    expect(await saveShot(payload, 'nope', crypto.randomUUID(), jpeg)).toMatchObject({ status: 404 })
    expect(await countShots(payload, ticket.id)).toBe(0)
  })

  it('stops reading a photo that is too big, even when its length is not given', async () => {
    const { code } = await makeTicket()
    const send = (body: BodyInit) =>
      POST(new Request('http://localhost:3000', { method: 'POST', headers: { 'content-type': 'image/jpeg', 'x-shot': crypto.randomUUID() }, body, duplex: 'half' } as RequestInit), {
        params: Promise.resolve({ code }),
      })
    let sent = 0
    const endless = new ReadableStream({
      pull(c) {
        sent += 65536
        c.enqueue(new Uint8Array(65536))
      },
    })
    expect((await send(endless)).status).toBe(413)
    expect(sent).toBeLessThan(MAX_SHOT_BYTES + 5 * 65536)
    expect(await (await send(new Blob([jpeg]))).json()).toEqual({ taken: 1 })
  })

  it('shows nobody a photo before it develops, then only its owner', async () => {
    const [ticket, stranger] = [await makeTicket(), await makeTicket()]
    await snap(ticket)
    expect(await developedShots(payload, ticket.id)).toEqual([])
    const [shot] = await developedShots(payload, ticket.id, nextWeek)
    const mine = withCode(shot.url!, ticket.code)
    expect((await openFile(mine)).status).toBe(403)
    expect((await openFile(shot.url!, adminToken)).status).toBe(200)

    await payload.update({ collection: 'shots', id: shot.id, data: { developsAt: new Date(Date.now() - 1000).toISOString() } })
    const file = await openFile(mine)
    expect(file.status).toBe(200)
    expect(file.headers.get('content-type')).toBe('image/jpeg')
    expect((await openFile(shot.url!)).status).toBe(403)
    expect((await openFile(withCode(shot.url!, stranger.code))).status).toBe(403)
    expect((await openFile('/api/shots')).status).toBe(403)
    expect((await openFile(withCode('/api/shots', ticket.code))).status).toBe(403)
  })

  it('puts only the photos the team picked on the event page', async () => {
    const ticket = await makeTicket()
    await snap(ticket)
    await snap(ticket)
    const [picked, other] = await developedShots(payload, ticket.id, nextWeek)
    await payload.update({ collection: 'shots', id: picked.id, data: { status: 'shared' } })
    expect(await sharedShots(payload, night.id)).toEqual([])
    expect((await openFile(picked.url!)).status).toBe(403)
    expect((await sharedShots(payload, night.id, nextWeek)).map((s) => s.id)).toEqual([picked.id])
    const developsAt = new Date(Date.now() - 1000).toISOString()
    for (const s of [picked, other]) await payload.update({ collection: 'shots', id: s.id, data: { developsAt } })
    expect((await openFile(picked.url!)).status).toBe(200)
    expect((await openFile(other.url!)).status).toBe(403)
  })

  it('is gone while switched off', async () => {
    const ticket = await makeTicket()
    await snap(ticket)
    const [shot] = await developedShots(payload, ticket.id, nextWeek)
    await switchCamera(false)
    try {
      expect(await findCamera(payload, ticket.code)).toBeNull()
      expect(await snap(ticket)).toMatchObject({ status: 404 })
      expect(await sharedShots(payload, night.id, nextWeek)).toEqual([])
      expect((await openFile(shot.url!, adminToken)).status).toBe(403)
    } finally {
      await switchCamera(true)
    }
  })
})
