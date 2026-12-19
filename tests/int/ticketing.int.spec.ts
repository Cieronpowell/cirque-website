// @vitest-environment node
import { createHmac } from 'node:crypto'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import type { Event, TicketTier, User } from '@/payload-types'
import type { SquareClient } from '@/lib/ticketing/square'
import {
  checkInTicket,
  completeOrder,
  eventTiers,
  findOrderByToken,
  handleSquareWebhook,
  orderTickets,
  refundOrder,
  startCheckout,
  syncOrderWithSquare,
  type TicketingDeps,
} from '@/lib/ticketing/service'

let payload: Payload
let event: Event
let early: TicketTier
let tier1: TicketTier
let staff: User
const tag = `tix-${Date.now()}`
const siteUrl = 'https://cirque.test'
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString()

function fakeSquare(): SquareClient & { createPaymentLink: ReturnType<typeof vi.fn> } {
  return {
    createPaymentLink: vi.fn(async (input) => ({
      paymentLinkId: `PL-${input.orderNumber}`,
      url: `https://square.link/u/${input.orderNumber}`,
      squareOrderId: `SQ-${input.orderNumber}`,
      total: -1,
      tax: 0,
    })),
    getOrder: vi.fn(),
    getPayment: vi.fn(),
    refundPayment: vi.fn(async () => ({ id: 'R1', status: 'PENDING' })),
  } as never
}

const deps = (over: Partial<TicketingDeps> = {}): TicketingDeps => ({
  payload,
  square: fakeSquare(),
  mode: 'sandbox',
  siteUrl,
  ...over,
})

const buyer = { name: 'Ada Lovelace', email: `${tag}@example.com`, acceptPolicy: true }

async function cleanup() {
  const ev = await payload.find({ collection: 'events', where: { title: { contains: tag } }, limit: 10, depth: 0 })
  for (const e of ev.docs) {
    await payload.delete({ collection: 'tickets', where: { event: { equals: e.id } }, overrideAccess: true })
    await payload.delete({ collection: 'orders', where: { event: { equals: e.id } }, overrideAccess: true })
    await payload.delete({ collection: 'ticket-tiers', where: { event: { equals: e.id } } })
  }
  await payload.delete({ collection: 'promo-codes', where: { code: { like: 'INT' } } })
  await payload.delete({ collection: 'events', where: { title: { contains: tag } } })
  await payload.delete({ collection: 'users', where: { email: { contains: tag } } })
}

describe('ticketing', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    vi.spyOn(payload, 'sendEmail').mockResolvedValue(undefined as never)
    await cleanup()
    staff = await payload.create({ collection: 'users', data: { email: `door-${tag}@example.com`, password: 'pw-123456' } })
    await payload.updateGlobal({
      slug: 'ticketing-settings',
      data: { bookingFee: 1, maxTicketsPerOrder: 6, holdMinutes: 15, gst: { enabled: false, rate: 5 } },
    })
  })

  beforeEach(async () => {
    vi.mocked(payload.sendEmail).mockClear()
    await cleanup()
    staff = await payload.create({ collection: 'users', data: { email: `door-${tag}@example.com`, password: 'pw-123456' } })
    event = await payload.create({
      collection: 'events',
      data: { title: `Night Circus ${tag}`, date: inDays(10), category: 'club-nights', _status: 'published' },
    })
    early = await payload.create({
      collection: 'ticket-tiers',
      data: { event: event.id, name: 'Early bird', price: 25, capacity: 3, sortOrder: 1 },
    })
    tier1 = await payload.create({
      collection: 'ticket-tiers',
      data: { event: event.id, name: 'Tier 1', price: 30, capacity: 100, sortOrder: 2 },
    })
  })

  afterAll(async () => {
    await cleanup()
    await payload.updateGlobal({ slug: 'ticketing-settings', data: { bookingFee: 0, maxTicketsPerOrder: 10 } })
  })

  it('opens tiers in order and shows what is left', async () => {
    const tiers = await eventTiers(payload, event)
    expect(tiers.map((t) => [t.name, t.state, t.remaining])).toEqual([
      ['Early bird', 'on-sale', 3],
      ['Tier 1', 'locked', 100],
    ])
  })

  it('holds tickets, prices the order and sends the fan to Square', async () => {
    const d = deps()
    const res = await startCheckout(d, { ...buyer, eventId: event.id, quantities: { [early.id]: 2 } })
    expect(res).toMatchObject({ ok: true })
    if (!res.ok) return
    expect(res.redirectUrl).toBe(`https://square.link/u/${res.orderNumber}`)

    const call = (d.square as ReturnType<typeof fakeSquare>).createPaymentLink.mock.calls[0][0]
    expect(call.lines).toEqual([{ name: `Night Circus ${tag} – Early bird`, quantity: 2, unitPrice: 2500 }])
    expect(call.bookingFee).toEqual({ perTicket: 100, tickets: 2 })
    expect(call.redirectUrl).toMatch(new RegExp(`^${siteUrl}/tickets/order/[A-Z2-9]{32}$`))

    const order = (await payload.find({ collection: 'orders', where: { orderNumber: { equals: res.orderNumber } } })).docs[0]
    expect(order).toMatchObject({ status: 'pending', subtotal: 50, bookingFee: 2, total: 52, buyerEmail: buyer.email })
    expect(order.square?.orderId).toBe(`SQ-${res.orderNumber}`)
    expect((await eventTiers(payload, event))[0].remaining).toBe(1)
  })

  it('never sells more than a tier holds', async () => {
    const d = deps()
    const first = await startCheckout(d, { ...buyer, eventId: event.id, quantities: { [early.id]: 3 } })
    expect(first.ok).toBe(true)
    const second = await startCheckout(d, { ...buyer, eventId: event.id, quantities: { [early.id]: 1 } })
    expect(second).toMatchObject({ ok: false, field: 'quantities' })
    // Early bird is now sold out (held), so Tier 1 opens.
    expect((await eventTiers(payload, event)).map((t) => t.state)).toEqual(['sold-out', 'on-sale'])
  })

  it('lets two checkouts race for the last tickets without overselling', async () => {
    const d = deps()
    const results = await Promise.all(
      Array.from({ length: 4 }, () => startCheckout(d, { ...buyer, eventId: event.id, quantities: { [early.id]: 2 } })),
    )
    const sold = results.filter((r) => r.ok).length * 2
    expect(sold).toBeLessThanOrEqual(3)
    expect((await eventTiers(payload, event))[0].taken).toBeLessThanOrEqual(3)
  })

  it('frees held tickets once the hold times out', async () => {
    const later = new Date(Date.now() + 20 * 60_000)
    await startCheckout(deps(), { ...buyer, eventId: event.id, quantities: { [early.id]: 3 } })
    expect((await eventTiers(payload, event, later))[0].remaining).toBe(3)
  })

  it('validates the buyer, quantities and policy', async () => {
    const d = deps()
    const go = (over: object) => startCheckout(d, { ...buyer, eventId: event.id, quantities: { [early.id]: 1 }, ...over })
    expect(await go({ name: ' ' })).toMatchObject({ ok: false, field: 'name' })
    expect(await go({ email: 'nope' })).toMatchObject({ ok: false, field: 'email' })
    expect(await go({ acceptPolicy: false })).toMatchObject({ ok: false, field: 'acceptPolicy' })
    expect(await go({ quantities: {} })).toMatchObject({ ok: false, field: 'quantities' })
    expect(await go({ quantities: { [early.id]: 1.5 } })).toMatchObject({ ok: false, field: 'quantities' })
    expect(await go({ quantities: { [tier1.id]: 1 } })).toMatchObject({ ok: false, error: 'Tier 1 is not on sale.' })
    expect(await go({ quantities: { [early.id]: 4 } })).toMatchObject({ ok: false, error: 'Only 3 Early bird ticket(s) left.' })
    expect(await startCheckout(deps({ mode: 'off' }), { ...buyer, eventId: event.id, quantities: { [early.id]: 1 } })).toMatchObject({ ok: false })
  })

  it('refuses draft events', async () => {
    const draft = await payload.create({
      collection: 'events',
      data: { title: `Draft ${tag}`, date: inDays(5), category: 'events', _status: 'draft' },
      draft: true,
    })
    const t = await payload.create({ collection: 'ticket-tiers', data: { event: draft.id, name: 'GA', price: 10, capacity: 10 } })
    expect(await startCheckout(deps(), { ...buyer, eventId: draft.id, quantities: { [t.id]: 1 } })).toMatchObject({
      ok: false,
      error: 'That event is not available.',
    })
  })

  it('applies promo codes and enforces their limits', async () => {
    await payload.create({ collection: 'promo-codes', data: { code: 'int10', discountType: 'percent', amount: 10, maxUses: 1 } })
    const d = deps()
    const res = await startCheckout(d, { ...buyer, eventId: event.id, quantities: { [early.id]: 2 }, promoCode: ' Int10 ' })
    expect(res.ok).toBe(true)
    const order = (await payload.find({ collection: 'orders', where: { orderNumber: { equals: (res as { orderNumber: string }).orderNumber } } })).docs[0]
    expect(order).toMatchObject({ subtotal: 50, discount: 5, total: 47 })

    expect(await startCheckout(d, { ...buyer, eventId: event.id, quantities: { [early.id]: 1 }, promoCode: 'INT10' })).toMatchObject({
      ok: false,
      field: 'promoCode',
      error: 'That code has been fully used.',
    })
    expect(await startCheckout(d, { ...buyer, eventId: event.id, quantities: { [early.id]: 1 }, promoCode: 'NOPE' })).toMatchObject({
      ok: false,
      field: 'promoCode',
    })
  })

  it('issues free orders without Square', async () => {
    await payload.create({ collection: 'promo-codes', data: { code: 'INTCOMP', discountType: 'percent', amount: 100 } })
    const d = deps()
    const res = await startCheckout(d, { ...buyer, eventId: event.id, quantities: { [early.id]: 1 }, promoCode: 'INTCOMP' })
    expect(res.ok && res.redirectUrl).toMatch(/\/tickets\/order\//)
    expect((d.square as ReturnType<typeof fakeSquare>).createPaymentLink).not.toHaveBeenCalled()
    const order = (await payload.find({ collection: 'orders', where: { buyerEmail: { equals: buyer.email } } })).docs[0]
    expect(order.status).toBe('comp')
    expect(await orderTickets(payload, order.id)).toHaveLength(1)
  })

  it('releases the hold if Square is down', async () => {
    const square = fakeSquare()
    square.createPaymentLink.mockRejectedValue(new Error('boom'))
    const res = await startCheckout(deps({ square }), { ...buyer, eventId: event.id, quantities: { [early.id]: 3 } })
    expect(res.ok).toBe(false)
    expect((await eventTiers(payload, event))[0].remaining).toBe(3)
  })

  describe('after payment', () => {
    const signatureKey = 'whsec-test'
    const notificationUrl = `${siteUrl}/api/square/webhook`
    const signed = (body: object) => {
      const raw = JSON.stringify(body)
      return { body: raw, signatureKey, notificationUrl, signature: createHmac('sha256', signatureKey).update(notificationUrl + raw).digest('base64') }
    }

    async function pendingOrder() {
      const res = await startCheckout(deps(), { ...buyer, eventId: event.id, quantities: { [early.id]: 2 } })
      if (!res.ok) throw new Error(res.error)
      return (await payload.find({ collection: 'orders', where: { orderNumber: { equals: res.orderNumber } } })).docs[0]
    }

    const paymentEvent = (orderId: string, amount: number, status = 'COMPLETED') => ({
      type: 'payment.updated',
      data: {
        object: {
          payment: {
            id: 'PAY1',
            status,
            order_id: orderId,
            amount_money: { amount, currency: 'CAD' },
            processing_fee: [{ amount_money: { amount: 176, currency: 'CAD' } }],
            receipt_url: 'https://squareup.com/receipt/1',
          },
        },
      },
    })

    it('rejects webhooks with a bad signature', async () => {
      const req = signed({ type: 'payment.updated' })
      expect(await handleSquareWebhook(deps(), { ...req, signature: 'forged' })).toMatchObject({ status: 401 })
    })

    it('completes the order, issues tickets and emails them, once', async () => {
      const order = await pendingOrder()
      const d = deps()
      const req = signed(paymentEvent(order.square!.orderId!, 5200))
      // Square sends payment.created and payment.updated close together.
      const both = await Promise.all([handleSquareWebhook(d, req), handleSquareWebhook(d, req)])
      expect(both).toEqual([
        { status: 200, reason: 'completed' },
        { status: 200, reason: 'completed' },
      ])

      const after = await payload.findByID({ collection: 'orders', id: order.id })
      expect(after).toMatchObject({ status: 'paid', processingFee: 1.76 })
      expect(after.square?.paymentId).toBe('PAY1')
      expect(after.emailSentAt).toBeTruthy()
      const tickets = await orderTickets(payload, order.id)
      expect(tickets.map((t) => t.status)).toEqual(['valid', 'valid'])
      expect(vi.mocked(payload.sendEmail).mock.calls.filter((c) => (c[0] as { to: string }).to === buyer.email)).toHaveLength(1)
    })

    it('does not issue tickets when Square was paid less than the total', async () => {
      const order = await pendingOrder()
      await handleSquareWebhook(deps(), signed(paymentEvent(order.square!.orderId!, 100)))
      expect((await payload.findByID({ collection: 'orders', id: order.id })).status).toBe('pending')
    })

    it('honours a payment that lands after the hold expired', async () => {
      const order = await pendingOrder()
      await payload.update({ collection: 'orders', id: order.id, data: { status: 'expired' }, overrideAccess: true })
      await payload.update({ collection: 'tickets', where: { order: { equals: order.id } }, data: { status: 'void' } })
      await completeOrder(deps(), order.id, { paymentId: 'LATE' })
      expect((await orderTickets(payload, order.id)).length).toBe(2)
    })

    it('checks the order with Square when the fan comes back before the webhook', async () => {
      const order = await pendingOrder()
      const square = fakeSquare()
      vi.mocked(square.getOrder).mockResolvedValue({ id: 'x', tenders: [{ payment_id: 'PAY2' }] })
      vi.mocked(square.getPayment).mockResolvedValue(paymentEvent(order.square!.orderId!, 5200).data.object.payment as never)
      await syncOrderWithSquare(deps({ square }), order)
      expect((await payload.findByID({ collection: 'orders', id: order.id })).status).toBe('paid')
    })

    it('finds orders by their secret token only', async () => {
      const order = await pendingOrder()
      const full = await payload.findByID({ collection: 'orders', id: order.id, overrideAccess: true, showHiddenFields: true })
      expect((await findOrderByToken(payload, full.accessToken))?.id).toBe(order.id)
      expect(await findOrderByToken(payload, 'nope')).toBeNull()
      expect(await findOrderByToken(payload, 'A'.repeat(32))).toBeNull()
    })

    it('checks tickets in once at the door', async () => {
      const order = await pendingOrder()
      await completeOrder(deps(), order.id, { paymentId: 'P' })
      const [t] = await orderTickets(payload, order.id)
      expect(await checkInTicket(payload, { code: t.code.toLowerCase(), eventId: event.id, user: staff })).toMatchObject({ result: 'ok' })
      expect(await checkInTicket(payload, { code: t.code, eventId: event.id, user: staff })).toMatchObject({ result: 'already' })
      expect(await checkInTicket(payload, { code: 'ZZZZZZZZZZZZZZZZZZZZ', user: staff })).toMatchObject({ result: 'invalid' })
      expect(await checkInTicket(payload, { code: t.code, eventId: 999999, user: staff })).toMatchObject({ result: 'invalid' })
    })

    it('does not let unpaid held tickets in', async () => {
      const order = await pendingOrder()
      const { docs } = await payload.find({ collection: 'tickets', where: { order: { equals: order.id } } })
      expect(await checkInTicket(payload, { code: docs[0].code, user: staff })).toMatchObject({ result: 'invalid', message: 'Ticket is not paid.' })
    })

    it('refunds a paid order through Square and voids its tickets', async () => {
      const order = await pendingOrder()
      await completeOrder(deps(), order.id, { paymentId: 'PAY9' })
      const d = deps()
      const res = await refundOrder(d, order.id, 'Event cancelled')
      expect(res.ok).toBe(true)
      expect(d.square!.refundPayment).toHaveBeenCalledWith(expect.objectContaining({ paymentId: 'PAY9', amount: 5200 }))
      const after = await payload.findByID({ collection: 'orders', id: order.id })
      expect(after).toMatchObject({ status: 'refunded', refundedAmount: 52 })
      expect(await orderTickets(payload, order.id)).toHaveLength(0)
      expect((await refundOrder(d, order.id, 'again')).ok).toBe(false)
    })
  })

  describe('access', () => {
    it('keeps orders, tickets and promo codes private from the public API', async () => {
      await startCheckout(deps(), { ...buyer, eventId: event.id, quantities: { [early.id]: 1 } })
      for (const collection of ['orders', 'tickets', 'promo-codes', 'ledger-entries'] as const) {
        await expect(payload.find({ collection, overrideAccess: false })).rejects.toThrow()
      }
      // Tier prices are public.
      const pub = await payload.find({ collection: 'ticket-tiers', where: { event: { equals: event.id } }, overrideAccess: false })
      expect(pub.totalDocs).toBe(2)
    })

    it('never lets anyone create orders or tickets through the API', async () => {
      await expect(
        payload.create({
          collection: 'orders',
          overrideAccess: false,
          user: staff,
          data: { orderNumber: 'X', accessToken: 'Y', event: event.id, buyerName: 'x', buyerEmail: 'x@x.co', status: 'paid' },
        }),
      ).rejects.toThrow()
    })

    it('does not return the order access token to staff', async () => {
      await startCheckout(deps(), { ...buyer, eventId: event.id, quantities: { [early.id]: 1 } })
      const res = await payload.find({ collection: 'orders', where: { buyerEmail: { equals: buyer.email } }, overrideAccess: false, user: staff })
      expect(res.docs[0]).toBeTruthy()
      expect(res.docs[0].accessToken).toBeUndefined()
    })
  })
})
