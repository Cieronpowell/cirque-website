// @vitest-environment node
import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import type { Event, TicketTier } from '@/payload-types'
import { cronToken } from '@/lib/cronAuth'
import type { FeatureKey } from '@/lib/featureFlags'
import { MAX_PER_RUN, sendDayBeforeEmails } from '@/lib/ticketing/dayBefore'
import { newAccessToken, newOrderNumber, newTicketCode } from '@/lib/ticketing/codes'

let payload: Payload
let event: Event
let tier: TicketTier
const tag = `daybefore-${Date.now()}`
// 10 PM on Friday 16 July in Whistler. The emails go from noon on the 15th.
const DOORS = '2027-07-17T05:00:00.000Z'
const NOON = '2027-07-15T19:00:00.000Z'
const LAST_WEEK = '2027-07-08T19:00:00.000Z'

const switchOn = (...enabled: FeatureKey[]) => payload.updateGlobal({ slug: 'feature-flags', data: { enabled } })
const pause = vi.fn(async () => {})
const run = (at = NOON) => sendDayBeforeEmails({ payload, square: null, mode: 'off', siteUrl: 'https://cirque.test', now: () => new Date(at) }, pause)
const mail = () => vi.mocked(payload.sendEmail).mock.calls.map((c) => c[0] as { to: string; subject: string; html: string; replyTo?: string })
const sentTo = () => mail().map((m) => m.to)
const refuse = (status: number) => Object.assign(new Error(`Error sending email: ${status}`), { status })

let fan = 0
async function order(over: { status?: 'paid' | 'comp' | 'refunded' | 'pending'; paidAt?: string; tickets?: Array<'valid' | 'void' | 'checked-in'>; eventId?: number } = {}) {
  const buyerEmail = `${tag}-${fan++}@example.com`
  const forEvent = over.eventId ?? event.id
  const doc = await payload.create({
    collection: 'orders',
    data: {
      orderNumber: newOrderNumber(), accessToken: newAccessToken(), status: over.status ?? 'paid', event: forEvent,
      buyerName: 'Ada', buyerEmail, paidAt: over.paidAt ?? LAST_WEEK,
    },
    overrideAccess: true,
  })
  const codes: string[] = []
  for (const status of over.tickets ?? ['valid']) {
    const code = newTicketCode()
    codes.push(code)
    await payload.create({ collection: 'tickets', data: { code, event: forEvent, tier: tier.id, order: doc.id, status }, overrideAccess: true })
  }
  return { id: doc.id, buyerEmail, codes }
}
const sentAt = async (id: number) => (await payload.findByID({ collection: 'orders', id })).dayBeforeSentAt ?? null

async function clearOrders() {
  await payload.delete({ collection: 'tickets', where: { 'order.buyerEmail': { contains: tag } } })
  await payload.delete({ collection: 'orders', where: { buyerEmail: { contains: tag } } })
}

describe('the day-before email', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    vi.spyOn(payload, 'sendEmail').mockResolvedValue(undefined as never)
    const venue = await payload.create({ collection: 'venues', data: { name: `Venue ${tag}`, slug: tag, address: '4290 Mountain Square', city: 'Whistler, BC' } })
    event = await payload.create({
      collection: 'events',
      data: { title: `Night ${tag}`, date: DOORS, category: 'club-nights', venue: venue.id, _status: 'published' },
    })
    tier = await payload.create({ collection: 'ticket-tiers', data: { event: event.id, name: 'Early bird', price: 25, capacity: 500 } })
  })
  beforeEach(async () => {
    await clearOrders()
    await payload.delete({ collection: 'alerts', where: { id: { exists: true } } })
    await payload.update({ collection: 'events', id: event.id, data: { date: DOORS, _status: 'published' } })
    await switchOn('dayBeforeEmail')
    pause.mockClear()
    vi.mocked(payload.sendEmail).mockReset().mockResolvedValue(undefined as never)
  })
  afterAll(async () => {
    await switchOn()
    await clearOrders()
    await payload.delete({ collection: 'alerts', where: { id: { exists: true } } })
    await payload.delete({ collection: 'ticket-tiers', where: { event: { equals: event.id } } })
    await payload.delete({ collection: 'events', where: { title: { contains: tag } } })
    await payload.delete({ collection: 'venues', where: { slug: { equals: tag } } })
  })

  it('sends each order its own tickets, door time and venue, once', async () => {
    const ada = await order({ tickets: ['valid', 'valid', 'void'] })
    const free = await order({ status: 'comp' })
    expect(await run()).toEqual({ sent: 2, failed: 0 })
    expect(sentTo()).toEqual([ada.buyerEmail, free.buyerEmail])
    const [first] = mail()
    expect(first.subject).toBe(`Tomorrow: Night ${tag}, doors 10 PM`)
    expect(first.html).toContain(`Venue ${tag}`)
    expect(first.html).toContain('4290 Mountain Square')
    expect(first.html).toContain('Early bird')
    for (const code of ada.codes.slice(0, 2)) expect(first.html).toContain(`/tickets/qr/${code}`)
    for (const code of [ada.codes[2], ...free.codes]) expect(first.html).not.toContain(code)
    // Spaced out, so Resend's limit isn't hit.
    expect(pause).toHaveBeenCalledTimes(1)
    expect(await sentAt(ada.id)).toBe(NOON)

    expect(await run('2027-07-15T20:00:00.000Z')).toEqual({ sent: 0, failed: 0 })
    expect(mail()).toHaveLength(2)
  })

  it('leaves out refunded and unpaid orders, void tickets, and people who bought that afternoon', async () => {
    await order({ status: 'refunded', tickets: ['void'] })
    await order({ status: 'pending' })
    await order({ tickets: ['void'] })
    await order({ paidAt: '2027-07-15T19:30:00.000Z' })
    expect(await run('2027-07-15T20:00:00.000Z')).toEqual({ sent: 0, failed: 0 })
    expect(mail()).toHaveLength(0)
  })

  it('sends nothing while it is off, outside the hours, on other days, or for an unpublished event', async () => {
    await order()
    await switchOn()
    await run()
    await switchOn('dayBeforeEmail')
    for (const at of ['2027-07-15T18:00:00.000Z', '2027-07-16T04:00:00.000Z', '2027-07-14T19:00:00.000Z', '2027-07-16T19:00:00.000Z']) await run(at)
    await payload.update({ collection: 'events', id: event.id, data: { _status: 'draft' } })
    await run()
    expect(mail()).toHaveLength(0)
  })

  it('sends again when the event moves to a later date', async () => {
    const { id } = await order()
    await run()
    await payload.update({ collection: 'events', id: event.id, data: { date: '2027-07-24T05:00:00.000Z' } })
    const nextWeek = '2027-07-22T19:00:00.000Z'
    expect(await run(nextWeek)).toEqual({ sent: 1, failed: 0 })
    expect(await sentAt(id)).toBe(nextWeek)
  })

  it('sends one email when two jobs run at once', async () => {
    await order()
    const [a, b] = await Promise.all([run(), run()])
    expect(a.sent + b.sent).toBe(1)
    expect(mail()).toHaveLength(1)
  })

  it('stops when Resend is out of emails, tells the team, and finishes later', async () => {
    await switchOn('dayBeforeEmail', 'problemAlerts')
    const people = [await order(), await order(), await order()]
    vi.mocked(payload.sendEmail).mockResolvedValueOnce(undefined as never).mockRejectedValue(refuse(429))
    expect(await run()).toEqual({ sent: 1, failed: 1 })
    expect(sentTo()).toEqual(people.slice(0, 2).map((p) => p.buyerEmail))
    expect(await sentAt(people[1].id)).toBeNull()
    const alerts = async () => (await payload.find({ collection: 'alerts' })).docs
    expect(await alerts()).toMatchObject([{ key: `day-before-email:${event.id}`, status: 'open', kind: 'email' }])

    vi.mocked(payload.sendEmail).mockReset().mockResolvedValue(undefined as never)
    expect(await run('2027-07-15T20:00:00.000Z')).toEqual({ sent: 2, failed: 0 })
    expect(sentTo()).toEqual(people.slice(1).map((p) => p.buyerEmail))
    expect(await alerts()).toMatchObject([{ status: 'fixed' }])
  })

  it('carries on past a bad address, tells the team, and does not try it again', async () => {
    await switchOn('dayBeforeEmail', 'problemAlerts')
    const bad = await order()
    const good = await order()
    vi.mocked(payload.sendEmail).mockRejectedValueOnce(refuse(422))
    expect(await run()).toEqual({ sent: 1, failed: 1 })
    expect(sentTo().at(-1)).toBe(good.buyerEmail)
    expect(await run('2027-07-15T20:00:00.000Z')).toEqual({ sent: 0, failed: 0 })
    const { docs: alerts } = await payload.find({ collection: 'alerts' })
    expect(alerts).toMatchObject([{ status: 'open', count: 1, link: `/admin/collections/orders/${bad.id}` }])
    expect(alerts[0].detail).toContain(bad.buyerEmail)
  })

  it('is not held up by lots of orders with only void tickets', async () => {
    for (let i = 0; i < MAX_PER_RUN + 1; i++) await order({ tickets: ['void'] })
    const real = await order()
    expect(await run()).toEqual({ sent: 1, failed: 0 })
    expect(sentTo()).toEqual([real.buyerEmail])
  })

  it('splits a big crowd over several runs', async () => {
    for (let i = 0; i < MAX_PER_RUN + 2; i++) await order()
    expect(await run()).toEqual({ sent: MAX_PER_RUN, failed: 0 })
    expect(await run('2027-07-15T20:00:00.000Z')).toEqual({ sent: 2, failed: 0 })
    expect(new Set(sentTo()).size).toBe(MAX_PER_RUN + 2)
  })

  it('only runs for the scheduled job, which cannot be told the time on a real site', async () => {
    await order()
    const call = (authorization?: string) =>
      handleEndpoints({
        config,
        request: new Request('http://localhost:3000/api/cron/day-before', {
          method: 'POST',
          headers: { 'x-test-now': NOON, ...(authorization && { authorization }) },
        }),
      })
    expect((await call()).status).toBe(401)
    expect((await call('Cron nope')).status).toBe(401)
    const res = await call(`Cron ${await cronToken(process.env.PAYLOAD_SECRET!)}`)
    expect(await res.json()).toEqual({ ok: true, sent: 0, failed: 0 })
    expect(mail()).toHaveLength(0)
  })
})
