// @vitest-environment node
import { createHmac } from 'node:crypto'
import { getPayload, type Endpoint, type Payload, type PayloadRequest } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import type { User } from '@/payload-types'
import { ticketingEndpoints } from '@/lib/ticketing/endpoints'
import type { DoorTicket } from '@/lib/ticketing/doorSearch'
import { completeOrder, orderTickets, releaseOrder, startCheckout } from '@/lib/ticketing/service'

let payload: Payload
let staff: User
const tag = `tep-${Date.now()}`

const endpoint = (path: string) => ticketingEndpoints.find((e: Endpoint) => e.path === path)!
function req(opts: { user?: User | null; body?: unknown; raw?: string; headers?: Record<string, string>; url?: string; params?: Record<string, string> }) {
  const raw = opts.raw ?? JSON.stringify(opts.body ?? {})
  return {
    payload,
    user: opts.user ?? null,
    headers: new Headers(opts.headers ?? {}),
    url: opts.url ?? 'http://localhost/api/x',
    routeParams: opts.params ?? {},
    text: async () => raw,
    json: async () => JSON.parse(raw),
  } as unknown as PayloadRequest
}

async function cleanup() {
  const ev = await payload.find({ collection: 'events', where: { title: { contains: tag } }, depth: 0 })
  for (const e of ev.docs) {
    await payload.delete({ collection: 'tickets', where: { event: { equals: e.id } }, overrideAccess: true })
    await payload.delete({ collection: 'orders', where: { event: { equals: e.id } }, overrideAccess: true })
    await payload.delete({ collection: 'ticket-tiers', where: { event: { equals: e.id } } })
  }
  await payload.delete({ collection: 'events', where: { title: { contains: tag } } })
  await payload.delete({ collection: 'users', where: { email: { contains: tag } } })
  await payload.delete({ collection: 'ledger-entries', where: { description: { contains: tag } } })
}

async function paidOrder() {
  const event = await payload.create({
    collection: 'events',
    data: { title: `Endpoint ${tag}`, date: new Date(Date.now() + 864e5).toISOString(), category: 'events', _status: 'published' },
  })
  const tier = await payload.create({ collection: 'ticket-tiers', data: { event: event.id, name: 'GA', price: 20, capacity: 50 } })
  const deps = { payload, square: null, mode: 'fake' as const, siteUrl: 'http://localhost:3000' }
  const res = await startCheckout(deps, { eventId: event.id, quantities: { [tier.id]: 1 }, name: 'Bo', email: `${tag}@example.com`, acceptPolicy: true })
  if (!res.ok) throw new Error(res.error)
  const order = (await payload.find({ collection: 'orders', where: { orderNumber: { equals: res.orderNumber } } })).docs[0]
  await completeOrder(deps, order.id, { paymentId: 'P1' })
  return { event, order, tickets: await orderTickets(payload, order.id) }
}

const switchLookup = (on: boolean) => payload.updateGlobal({ slug: 'feature-flags', data: { enabled: on ? ['doorLookup'] : [] } })

describe('ticketing endpoints', () => {
  const env = { ...process.env }
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    vi.spyOn(payload, 'sendEmail').mockResolvedValue(undefined as never)
    await cleanup()
    staff = await payload.create({ collection: 'users', data: { email: `staff-${tag}@example.com`, password: 'pw-123456' } })
    Object.assign(process.env, { SQUARE_ENVIRONMENT: 'fake', ALLOW_FAKE_PAYMENTS: '1', SITE_URL: 'http://localhost:3000' })
    delete process.env.SQUARE_ACCESS_TOKEN
    await switchLookup(true)
  })
  afterAll(async () => {
    process.env = env
    await switchLookup(false)
    await cleanup()
  })

  it('needs a logged-in user for check-in, refunds, resends and exports', async () => {
    for (const path of ['/door/check-in', '/door/search', '/orders-admin/:id/refund', '/orders-admin/:id/resend', '/accounting/export.csv']) {
      const res = await endpoint(path).handler(req({ user: null, params: { id: '1' } }))
      expect(res.status, path).toBe(401)
    }
  })

  it('lets door staff check tickets in but not refund, resend or export', async () => {
    const door = await payload.create({ collection: 'users', data: { email: `door-${tag}@example.com`, password: 'pw-123456', role: 'door' } })
    for (const path of ['/orders-admin/:id/refund', '/orders-admin/:id/resend', '/accounting/export.csv']) {
      const res = await endpoint(path).handler(req({ user: door, params: { id: '1' } }))
      expect(res.status, path).toBe(403)
    }
    const { event, tickets } = await paidOrder()
    const res = await endpoint('/door/check-in').handler(req({ user: door, body: { code: tickets[0].code, eventId: event.id } }))
    expect(await res.json()).toMatchObject({ result: 'ok' })
  })

  it('reports when a resend is not possible', async () => {
    const res = await endpoint('/orders-admin/:id/resend').handler(req({ user: staff, params: { id: '999999' } }))
    expect(res.status).toBe(404)
  })

  it('checks a ticket in, then reports it as already scanned', async () => {
    const { event, tickets } = await paidOrder()
    const scan = () => endpoint('/door/check-in').handler(req({ user: staff, body: { code: tickets[0].code, eventId: event.id } }))
    expect(await (await scan()).json()).toMatchObject({ result: 'ok' })
    expect(await (await scan()).json()).toMatchObject({ result: 'already' })
    const junk = await endpoint('/door/check-in').handler(req({ user: staff, body: { code: '<script>' } }))
    expect(await junk.json()).toMatchObject({ result: 'invalid' })
  })

  it('finds a ticket by name, email or order number, for door staff, on that event only', async () => {
    const door = await payload.create({ collection: 'users', data: { email: `find-${tag}@example.com`, password: 'pw-123456', role: 'door' } })
    const { event, order, tickets } = await paidOrder()
    const other = await paidOrder()
    const find = async (query: unknown, eventId: unknown = event.id) => {
      const res = await endpoint('/door/search').handler(req({ user: door, body: { query, eventId } }))
      return { status: res.status, body: (await res.json()) as { tickets: DoorTicket[]; more: boolean } }
    }
    for (const query of ['bo', ' BO ', `${tag}@EXAMPLE`, order.orderNumber]) {
      const { body } = await find(query)
      expect(body.tickets.map((t) => t.id), query).toEqual([String(tickets[0].id)])
    }
    const { body } = await find('bo')
    expect(body).toEqual({ more: false, guests: [], tickets: [{ id: String(tickets[0].id), name: 'Bo', email: 't•••@example.com', tier: 'GA', status: 'valid' }] })
    expect((await find('nobody')).body.tickets).toEqual([])
    expect((await find('%%%')).status).toBe(400)
    expect((await find('b')).status).toBe(400)
    expect((await find('bo', null)).status).toBe(400)

    // Let in from the list: once, and only on the event the scanner is set to.
    const letIn = async (eventId: unknown) =>
      (await endpoint('/door/check-in').handler(req({ user: door, body: { ticketId: String(tickets[0].id), eventId } }))).json()
    expect(await letIn(other.event.id)).toMatchObject({ result: 'invalid' })
    expect(await letIn(event.id)).toMatchObject({ result: 'ok' })
    expect(await letIn(event.id)).toMatchObject({ result: 'already' })
    expect((await find('bo')).body.tickets[0].status).toBe('checked-in')
  })

  it('refuses the name search, and letting in from it, while the feature is off', async () => {
    const { event, tickets } = await paidOrder()
    await switchLookup(false)
    try {
      const find = await endpoint('/door/search').handler(req({ user: staff, body: { query: 'bo', eventId: event.id } }))
      expect(find.status).toBe(404)
      // The guest list shares the search, and must not find tickets.
      await payload.updateGlobal({ slug: 'feature-flags', data: { enabled: ['guestList'] } })
      const guestsOnly = await endpoint('/door/search').handler(req({ user: staff, body: { query: 'bo', eventId: event.id } }))
      expect(await guestsOnly.json()).toEqual({ tickets: [], guests: [], more: false })
      const letIn = await endpoint('/door/check-in').handler(req({ user: staff, body: { ticketId: tickets[0].id, eventId: event.id } }))
      expect(letIn.status).toBe(404)
      // Scanning the QR code is not part of the feature.
      const scan = await endpoint('/door/check-in').handler(req({ user: staff, body: { code: tickets[0].code, eventId: event.id } }))
      expect(await scan.json()).toMatchObject({ result: 'ok' })
    } finally {
      await switchLookup(true)
    }
  })

  it('shows a refunded ticket as void, but not the leftovers of an abandoned checkout', async () => {
    const { event, order, tickets } = await paidOrder()
    const tier = (await payload.find({ collection: 'ticket-tiers', where: { event: { equals: event.id } } })).docs[0]
    const deps = { payload, square: null, mode: 'fake' as const, siteUrl: 'http://localhost:3000' }
    const res = await startCheckout(deps, { eventId: event.id, quantities: { [tier.id]: 2 }, name: 'Bo', email: `${tag}@example.com`, acceptPolicy: true })
    if (!res.ok) throw new Error(res.error)
    const abandoned = (await payload.find({ collection: 'orders', where: { orderNumber: { equals: res.orderNumber } } })).docs[0]
    await releaseOrder(payload, abandoned.id)
    await endpoint('/orders-admin/:id/refund').handler(req({ user: staff, body: { reason: 'Storm' }, params: { id: String(order.id) } }))

    const found = await endpoint('/door/search').handler(req({ user: staff, body: { query: 'bo', eventId: event.id } }))
    expect(await found.json()).toMatchObject({ tickets: [{ id: String(tickets[0].id), status: 'void' }] })
  })

  it('leaves unpaid tickets out of the name search', async () => {
    const { event, tickets } = await paidOrder()
    await payload.update({ collection: 'tickets', id: tickets[0].id, data: { status: 'held' }, overrideAccess: true })
    const res = await endpoint('/door/search').handler(req({ user: staff, body: { query: 'bo', eventId: event.id } }))
    expect(await res.json()).toMatchObject({ tickets: [] })
  })

  it('refuses a scan with no event picked and leaves the ticket unused', async () => {
    const { tickets } = await paidOrder()
    for (const eventId of [undefined, null, '']) {
      const res = await endpoint('/door/check-in').handler(req({ user: staff, body: { code: tickets[0].code, eventId } }))
      expect(await res.json()).toMatchObject({ result: 'invalid', message: 'Pick the event first.' })
    }
    const after = await payload.findByID({ collection: 'tickets', id: tickets[0].id, overrideAccess: true })
    expect(after.status).toBe('valid')
  })

  it('refunds a paid order', async () => {
    const { order } = await paidOrder()
    const res = await endpoint('/orders-admin/:id/refund').handler(req({ user: staff, body: { reason: 'Storm' }, params: { id: String(order.id) } }))
    expect(res.status).toBe(200)
    expect((await payload.findByID({ collection: 'orders', id: order.id })).status).toBe('refunded')
  })

  it('exports accounts as CSV', async () => {
    const { event } = await paidOrder()
    await payload.create({
      collection: 'ledger-entries',
      data: { type: 'expense', date: new Date().toISOString(), category: 'venue', description: `Venue ${tag}`, amount: 100, event: event.id },
    })
    const res = await endpoint('/accounting/export.csv').handler(req({ user: staff, url: 'http://localhost/api/accounting/export.csv' }))
    expect(res.headers.get('content-type')).toMatch(/text\/csv/)
    const csv = await res.text()
    expect(csv).toContain(`Endpoint ${tag}`)
    expect(csv.split('\n')[0]).toMatch(/^Event,Date/)
  })

  it('accepts only signed Square webhooks', async () => {
    const env = process.env as Record<string, string | undefined>
    env.SQUARE_WEBHOOK_SIGNATURE_KEY = 'k'
    env.SITE_URL = 'https://cirque.test'
    const raw = JSON.stringify({ type: 'payment.updated', data: { object: { payment: { id: 'x', status: 'COMPLETED', order_id: 'none' } } } })
    const bad = await endpoint('/square/webhook').handler(req({ raw, headers: { 'x-square-hmacsha256-signature': 'nope' } }))
    expect(bad.status).toBe(401)
    let read = false
    const unsigned = { ...req({ raw }), text: async () => ((read = true), raw) } as unknown as PayloadRequest
    expect((await endpoint('/square/webhook').handler(unsigned)).status).toBe(401)
    expect(read).toBe(false)
    const sig = createHmac('sha256', 'k').update('https://cirque.test/api/square/webhook' + raw).digest('base64')
    const good = await endpoint('/square/webhook').handler(req({ raw, headers: { 'x-square-hmacsha256-signature': sig } }))
    expect(good.status).toBe(200)
  })
})
