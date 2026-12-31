// @vitest-environment node
import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import type { Event, Order, Ticket } from '@/payload-types'
import { deleteOldShots, emailReadyPhotos } from '@/lib/camera/job'
import { KEEP_DAYS } from '@/lib/camera/rules'
import { cronToken } from '@/lib/cronAuth'
import { newAccessToken, newOrderNumber, newTicketCode } from '@/lib/ticketing/codes'

const HOUR = 3_600_000
const DAY = 24 * HOUR
const tag = `photos-${Date.now()}`
// Far from any other test's photos, so the job only finds these.
const noon = new Date('2031-07-02T19:00:00.000Z')
const after = (ms: number) => new Date(noon.getTime() + ms)
let payload: Payload
let night: Event
let tier = 0

const switchCamera = (on: boolean) => payload.updateGlobal({ slug: 'feature-flags', data: { enabled: on ? ['nightCamera'] : [] } })
const makeOrder = (name: string) =>
  payload.create({
    collection: 'orders',
    data: { orderNumber: newOrderNumber(), accessToken: newAccessToken(), status: 'paid', event: night.id, buyerName: name, buyerEmail: `${name}-${tag}@example.com` },
  })
const makeTicket = (order: Order, status: Ticket['status'] = 'valid') =>
  payload.create({ collection: 'tickets', data: { code: newTicketCode(), event: night.id, tier, order: order.id, status } })
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=/9k=', 'base64')
const makeShot = (ticket: Ticket, status: 'new' | 'shared' | 'hidden' = 'new') =>
  payload.create({
    collection: 'shots',
    data: { event: night.id, ticket: ticket.id, status, sendKey: crypto.randomUUID(), developsAt: noon.toISOString() },
    file: { data: JPEG, mimetype: 'image/jpeg', name: `${crypto.randomUUID()}.jpg`, size: JPEG.length },
  })
type Mail = { to: string; subject: string; text: string; html: string }
const mails = () => vi.mocked(payload.sendEmail).mock.calls.map((c) => c[0] as Mail)
const run = (now = noon) => emailReadyPhotos(payload, now, 0)

describe('night camera job', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    night = await payload.create({ collection: 'events', data: { title: tag, date: after(-14 * HOUR).toISOString(), category: 'events', _status: 'published' } })
    tier = (await payload.create({ collection: 'ticket-tiers', data: { event: night.id, name: tag, price: 1, capacity: 50 } })).id
  })
  beforeEach(async () => {
    await switchCamera(true)
    vi.spyOn(payload, 'sendEmail').mockResolvedValue(undefined as never)
  })
  const clear = async () => {
    const event = { equals: night.id }
    for (const collection of ['shots', 'tickets', 'orders'] as const) await payload.delete({ collection, where: { event } })
  }
  afterEach(async () => {
    vi.restoreAllMocks()
    await clear()
  })
  afterAll(async () => {
    await switchCamera(false)
    await payload.delete({ collection: 'ticket-tiers', where: { event: { equals: night.id } } })
    await payload.delete({ collection: 'events', id: night.id })
  })

  it('emails each buyer once, with a link to every camera that has photos', async () => {
    const [maya, jo] = [await makeOrder('maya'), await makeOrder('jo')]
    const [a, b, unused] = [await makeTicket(maya), await makeTicket(maya, 'checked-in'), await makeTicket(maya)]
    for (const t of [a, a, b]) await makeShot(t)
    const other = await makeTicket(jo)
    await makeShot(other)

    expect(await run(after(-1000))).toBe(0)
    expect(await run()).toBe(2)
    const toMaya = mails().find((m) => m.to.startsWith('maya'))!
    expect(toMaya.subject).toBe(`Your photos from ${tag} are ready`)
    expect(toMaya.text).toContain('2 photos')
    expect(toMaya.text).toContain('1 photo:')
    for (const t of [a, b]) expect(toMaya.text).toContain(`/tickets/camera/${t.code}`)
    for (const t of [unused, other]) expect(toMaya.text).not.toContain(t.code)
    expect(await run(after(HOUR))).toBe(0)
    expect(mails()).toHaveLength(2)
  })

  it('sends one email when two runs overlap', async () => {
    await makeShot(await makeTicket(await makeOrder('kai')))
    await Promise.all([run(), run()])
    expect(mails()).toHaveLength(1)
  })

  it('leaves out refunded tickets, old nights, and everyone while switched off', async () => {
    await makeShot(await makeTicket(await makeOrder('void'), 'void'))
    expect(await run()).toBe(0)
    await makeShot(await makeTicket(await makeOrder('late')))
    expect(await run(after(3 * DAY))).toBe(0)
    await switchCamera(false)
    expect(await run()).toBe(0)
    expect(mails()).toHaveLength(0)
  })

  it('tries again next hour when an email fails, and stops early when none are going', async () => {
    for (const n of ['a', 'b', 'c', 'd']) await makeShot(await makeTicket(await makeOrder(n)))
    vi.mocked(payload.sendEmail).mockRejectedValue(new Error('429 daily_quota_exceeded'))
    expect(await run()).toBe(0)
    expect(mails()).toHaveLength(3)
    vi.mocked(payload.sendEmail).mockReset().mockResolvedValue(undefined as never)
    expect(await run(after(HOUR))).toBe(4)
  })

  it('deletes photos nobody published after a month, and never the published ones', async () => {
    const ticket = await makeTicket(await makeOrder('sam'))
    const [fresh, hidden, shared] = [await makeShot(ticket), await makeShot(ticket, 'hidden'), await makeShot(ticket, 'shared')]
    const left = async () => (await payload.find({ collection: 'shots', where: { event: { equals: night.id } }, sort: 'id' })).docs.map((s) => s.id)
    await deleteOldShots(payload, after(KEEP_DAYS * DAY - 1000))
    expect(await left()).toEqual([fresh.id, hidden.id, shared.id])
    // Still a promise to fans when the feature is off.
    await switchCamera(false)
    await deleteOldShots(payload, after(KEEP_DAYS * DAY))
    expect(await left()).toEqual([shared.id])
  })

  it('only runs for the scheduled job', async () => {
    const call = (authorization?: string) =>
      handleEndpoints({ config, request: new Request('http://localhost:3000/api/cron/photos', { method: 'POST', headers: authorization ? { authorization } : {} }) })
    expect((await call()).status).toBe(401)
    const ok = await call(`Cron ${await cronToken(process.env.PAYLOAD_SECRET!)}`)
    expect(await ok.json()).toMatchObject({ ok: true })
  })
})
