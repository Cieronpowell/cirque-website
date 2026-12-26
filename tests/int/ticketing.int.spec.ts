// @vitest-environment node
import { createHmac } from 'node:crypto'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import type { Event, TicketTier, User } from '@/payload-types'
import { SquareError, type SquareClient } from '@/lib/ticketing/square'
import {
  checkInTicket,
  completeOrder,
  eventTiers,
  findOrderByToken,
  handleSquareWebhook,
  orderTickets,
  payOrder,
  refundOrder,
  releaseOrder,
  startCheckout,
  syncOrderWithSquare,
  type TicketingDeps,
} from '@/lib/ticketing/service'
import { squareTotals } from '../helpers/squareTotals'

let payload: Payload
let event: Event
let early: TicketTier
let tier1: TicketTier
let staff: User
const tag = `tix-${Date.now()}`
const siteUrl = 'https://cirque.test'
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString()

type FakeSquare = SquareClient & { createOrder: ReturnType<typeof vi.fn>; createPayment: ReturnType<typeof vi.fn> }

function fakeSquare(): FakeSquare {
  return {
    createOrder: vi.fn(async (input) => ({ squareOrderId: `SQ-${input.orderNumber}`, ...squareTotals(input) })),
    // Square charges what it's asked to; tests override this for declines.
    createPayment: vi.fn(async (input) => ({
      id: `PAY-${input.orderNumber}`,
      status: 'COMPLETED',
      order_id: input.squareOrderId,
      amount_money: { amount: input.amount, currency: 'CAD' },
      processing_fee: [{ amount_money: { amount: 180, currency: 'CAD' } }],
      receipt_url: 'https://squareup.com/receipt/x',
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

let fan = 0
// Each checkout gets its own email, since one email can only have one unpaid checkout at a time.
const buyer = {
  name: 'Ada Lovelace',
  acceptPolicy: true,
  get email() {
    return `${tag}-${fan++}@example.com`
  },
}

async function cleanup() {
  const ev = await payload.find({ collection: 'events', where: { title: { contains: tag } }, limit: 10, depth: 0 })
  for (const e of ev.docs) {
    await payload.delete({ collection: 'tickets', where: { event: { equals: e.id } }, overrideAccess: true })
    await payload.delete({ collection: 'orders', where: { event: { equals: e.id } }, overrideAccess: true })
    await payload.delete({ collection: 'ticket-tiers', where: { event: { equals: e.id } } })
  }
  await payload.delete({ collection: 'promo-codes', where: { code: { like: 'INT' } } })
  await payload.delete({ collection: 'events', where: { title: { contains: tag } } })
  await payload.delete({ collection: 'venues', where: { name: { contains: tag } } })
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
    const venue = await payload.create({ collection: 'venues', data: { name: `Big Top ${tag}`, city: 'Pemberton' } })
    event = await payload.create({
      collection: 'events',
      data: { title: `Night Circus ${tag}`, date: inDays(10), category: 'club-nights', venue: venue.id, _status: 'published' },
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

  it('holds tickets, prices the order and makes a Square order for the card form', async () => {
    const d = deps()
    const res = await startCheckout(d, { ...buyer, eventId: event.id, quantities: { [early.id]: 2 } })
    expect(res).toMatchObject({ ok: true, next: 'pay', total: 5200, token: expect.stringMatching(/^[A-Z2-9]{32}$/) })
    if (!res.ok) return

    const call = (d.square as FakeSquare).createOrder.mock.calls[0][0]
    expect(call.lines).toEqual([{ name: `Night Circus ${tag} – Early bird`, quantity: 2, unitPrice: 2500 }])
    expect(call.bookingFee).toEqual({ perTicket: 100, tickets: 2 })

    const order = (await payload.find({ collection: 'orders', where: { orderNumber: { equals: res.orderNumber } } })).docs[0]
    expect(order).toMatchObject({ status: 'pending', subtotal: 50, bookingFee: 2, total: 52, buyerEmail: expect.stringContaining(tag) })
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
    // Racing fans may all be turned away, but each is told why and nothing stays held for them.
    expect(sold).toBeLessThanOrEqual(3)
    for (const r of results) if (!r.ok) expect(r.error).toMatch(/sold out|left/)
    expect((await eventTiers(payload, event))[0].taken).toBe(sold)
    // So the next fan can still buy what's left.
    expect(await startCheckout(d, { ...buyer, eventId: event.id, quantities: { [early.id]: 3 - sold } })).toMatchObject({ ok: true })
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

  describe('per-person limits', () => {
    const email = `limit-${tag}@example.com`
    const buy = (d: TicketingDeps, quantities: Record<string, number>, over: object = {}) =>
      startCheckout(d, { ...buyer, email, eventId: event.id, quantities, ...over })
    const payFor = async (d: TicketingDeps, res: Awaited<ReturnType<typeof startCheckout>>) => {
      if (!res.ok || res.next !== 'pay') throw new Error('expected a hold')
      expect(await payOrder(d, { token: res.token, sourceId: 'cnon:ok' })).toMatchObject({ ok: true })
      return (await payload.find({ collection: 'orders', where: { orderNumber: { equals: res.orderNumber } } })).docs[0]
    }
    const limit = (maxPerBuyer: number | null) => payload.update({ collection: 'ticket-tiers', id: early.id, data: { maxPerBuyer } })

    it('stops one person going over the limit in one order or across orders', async () => {
      await limit(1)
      const d = deps()
      expect(await buy(d, { [early.id]: 2 })).toMatchObject({ ok: false, field: 'quantities', error: 'Early bird is limited to 1 per person.' })
      await payFor(d, await buy(d, { [early.id]: 1 }))

      const again = 'Early bird is limited to 1 per person, and this email already has 1.'
      expect(await buy(d, { [early.id]: 1 })).toMatchObject({ ok: false, field: 'quantities', error: again })
      // The same inbox under another name is the same person.
      expect(await buy(d, { [early.id]: 1 }, { email: email.replace('@', '+2@').toUpperCase() })).toMatchObject({ ok: false, error: again })
      // Someone else can still buy.
      expect(await startCheckout(d, { ...buyer, eventId: event.id, quantities: { [early.id]: 1 } })).toMatchObject({ ok: true })
    })

    it.each([
      ['an underscore', 'a_da-%@example.com', 'a_da-%+x@example.com'],
      ['a long address', `${'long.name'.repeat(6)}-%@example.com`, `${'long.name'.repeat(6)}-%+x@example.com`],
      ['Gmail dots', 'a.da%@gmail.com', 'ad.a%@googlemail.com'],
    ])('recognises the same person with %s', async (_, first, second) => {
      await limit(1)
      const d = deps()
      const stamp = String(Date.now()).slice(-8)
      const as = (e: string) => ({ email: e.replace('%', stamp) })
      const [a, b] = [as(first), as(second)]
      await payFor(d, await buy(d, { [early.id]: 1 }, a))
      expect(await buy(d, { [early.id]: 1 }, b)).toMatchObject({ ok: false, error: expect.stringContaining('already has 1') })
    })

    it('lets one person add tickets from the next tier for friends', async () => {
      await limit(1)
      const d = deps()
      await payFor(d, await buy(d, { [early.id]: 1, [tier1.id]: 3 }))
      expect(await buy(d, { [tier1.id]: 2 })).toMatchObject({ ok: true })
    })

    it('gives the allowance back when a hold is dropped or the order is refunded', async () => {
      await limit(1)
      const d = deps()
      const first = await buy(d, { [early.id]: 1 })
      if (!first.ok || first.next !== 'pay') throw new Error('expected a hold')
      await releaseOrder(payload, (await findOrderByToken(payload, first.token))!.id)

      const paid = await payFor(d, await buy(d, { [early.id]: 1 }))
      expect(await refundOrder(d, paid.id, 'test')).toMatchObject({ ok: true })
      expect(await buy(d, { [early.id]: 1 })).toMatchObject({ ok: true })
    })

    it('holds when one person checks out twice at the same moment', async () => {
      await limit(1)
      const d = deps()
      // Different spellings of one inbox, so the one-unpaid-checkout-per-email rule doesn't catch it.
      const results = await Promise.all(
        ['+a@', '+b@', '+c@'].map((at) => buy(d, { [early.id]: 1 }, { email: email.replace('@', at) })),
      )
      const won = results.filter((r) => r.ok).length
      expect(won).toBeLessThanOrEqual(1)
      expect((await eventTiers(payload, event))[0].taken).toBe(won)
      // If all three were turned away, trying again works.
      if (!won) expect(await buy(d, { [early.id]: 1 })).toMatchObject({ ok: true })
    })

    it('only accepts a whole number of 1 or more, or blank', async () => {
      await expect(limit(0)).rejects.toThrow()
      await expect(limit(1.5)).rejects.toThrow()
      expect((await limit(null)).maxPerBuyer).toBeNull()
    })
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
    expect(res).toMatchObject({ ok: true, next: 'done', redirectUrl: expect.stringMatching(/\/tickets\/order\//) })
    expect((d.square as FakeSquare).createOrder).not.toHaveBeenCalled()
    const order = (await payload.find({ collection: 'orders', where: { buyerEmail: { contains: tag } } })).docs[0]
    expect(order.status).toBe('comp')
    expect(await orderTickets(payload, order.id)).toHaveLength(1)
  })

  it('releases the hold if Square is down', async () => {
    const square = fakeSquare()
    square.createOrder.mockRejectedValue(new Error('boom'))
    const res = await startCheckout(deps({ square }), { ...buyer, eventId: event.id, quantities: { [early.id]: 3 } })
    expect(res.ok).toBe(false)
    expect((await eventTiers(payload, event))[0].remaining).toBe(3)
  })

  describe('paying on the event page', () => {
    async function held(d: TicketingDeps, qty = 2) {
      const res = await startCheckout(d, { ...buyer, eventId: event.id, quantities: { [early.id]: qty } })
      if (!res.ok || res.next !== 'pay') throw new Error('expected a hold')
      return res
    }
    const orderOf = async (orderNumber: string) =>
      (await payload.find({ collection: 'orders', where: { orderNumber: { equals: orderNumber } }, overrideAccess: true })).docs[0]

    it('charges the card token for the Square order and issues the tickets', async () => {
      const d = deps()
      const hold = await held(d)
      const res = await payOrder(d, { token: hold.token, sourceId: 'cnon:card-ok' })
      expect(res).toEqual({ ok: true, redirectUrl: `${siteUrl}/tickets/order/${hold.token}` })

      const call = (d.square as FakeSquare).createPayment.mock.calls[0][0]
      expect(call).toMatchObject({ sourceId: 'cnon:card-ok', amount: 5200, squareOrderId: `SQ-${hold.orderNumber}` })
      const order = await orderOf(hold.orderNumber)
      expect(order).toMatchObject({ status: 'paid', processingFee: 1.8 })
      expect(order.square?.paymentId).toBe(`PAY-${hold.orderNumber}`)
      expect(await orderTickets(payload, order.id)).toHaveLength(2)
      expect(payload.sendEmail).toHaveBeenCalledTimes(1)

      // Pressing Pay again (or a refresh) doesn't charge twice.
      expect(await payOrder(d, { token: hold.token, sourceId: 'cnon:card-ok' })).toMatchObject({ ok: true })
      expect((d.square as FakeSquare).createPayment).toHaveBeenCalledTimes(1)
    })

    it('keeps the hold after a declined card so the fan can try another', async () => {
      const d = deps()
      const square = d.square as FakeSquare
      const hold = await held(d)
      square.createPayment.mockRejectedValueOnce(new SquareError('declined', 402, [{ code: 'GENERIC_DECLINE' }]))
      expect(await payOrder(d, { token: hold.token, sourceId: 'cnon:bad' })).toEqual({
        ok: false,
        error: 'Your card was declined. Please try another card.',
      })
      expect((await orderOf(hold.orderNumber)).status).toBe('pending')
      expect((await eventTiers(payload, event))[0].remaining).toBe(1)

      expect(await payOrder(d, { token: hold.token, sourceId: 'cnon:good' })).toMatchObject({ ok: true })
      const keys = square.createPayment.mock.calls.map((c) => c[0].idempotencyKey)
      expect(new Set(keys).size).toBe(2)
      expect((await orderOf(hold.orderNumber)).status).toBe('paid')
    })

    it('never asks for another card once Square has charged, even if finishing the order fails', async () => {
      const d = deps()
      const square = d.square as FakeSquare
      const hold = await held(d)
      const pay = square.createPayment.getMockImplementation() as (input: unknown) => Promise<unknown>
      let spy: { mockRestore: () => void } | undefined
      square.createPayment.mockImplementationOnce(async (input: unknown) => {
        const payment = await pay(input)
        // The next database read (finishing the order) fails.
        spy = vi.spyOn(payload, 'find').mockRejectedValueOnce(new Error('D1 hiccup'))
        return payment
      })
      expect(await payOrder(d, { token: hold.token, sourceId: 'cnon:card-ok' })).toEqual({
        ok: true,
        redirectUrl: `${siteUrl}/tickets/order/${hold.token}`,
      })
      spy?.mockRestore()
      expect((await orderOf(hold.orderNumber)).status).toBe('pending')
    })

    it('sends the fan to their order page while Square is still processing', async () => {
      const d = deps()
      const square = d.square as FakeSquare
      const hold = await held(d)
      square.createPayment.mockResolvedValueOnce({ id: 'P-WAIT', status: 'PENDING', order_id: `SQ-${hold.orderNumber}` })
      expect(await payOrder(d, { token: hold.token, sourceId: 'cnon:slow' })).toMatchObject({ ok: true })
      square.createPayment.mockResolvedValueOnce({ id: 'P-FAIL', status: 'FAILED' })
      const other = await held(d, 1)
      expect(await payOrder(d, { token: other.token, sourceId: 'cnon:x' })).toMatchObject({ ok: false })
    })

    it('refuses to charge once the hold has run out, and gives the tickets back', async () => {
      const hold = await held(deps())
      const later = deps({ now: () => new Date(Date.now() + 60 * 60_000) })
      expect(await payOrder(later, { token: hold.token, sourceId: 'cnon:card-ok' })).toMatchObject({ ok: false, startAgain: true })
      expect((later.square as FakeSquare).createPayment).not.toHaveBeenCalled()
      expect((await orderOf(hold.orderNumber)).status).toBe('expired')
      expect((await eventTiers(payload, event))[0].remaining).toBe(3)
    })

    it('rejects unknown orders and missing card tokens', async () => {
      const d = deps()
      expect(await payOrder(d, { token: 'NOT-A-TOKEN', sourceId: 'x' })).toMatchObject({ ok: false, startAgain: true })
      const hold = await held(d)
      expect(await payOrder(d, { token: hold.token, sourceId: '  ' })).toMatchObject({ ok: false, error: 'Please enter your card details.' })
    })

    it('uses a pretend card in test mode', async () => {
      const d = deps({ mode: 'fake', square: null })
      const hold = await held(d)
      expect(hold.total).toBe(5200)
      expect(await payOrder(d, { token: hold.token, sourceId: 'fake-decline' })).toMatchObject({ ok: false })
      expect(await payOrder(d, { token: hold.token, sourceId: 'fake-ok' })).toMatchObject({ ok: true })
      expect((await orderOf(hold.orderNumber)).status).toBe('paid')
    })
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
      const sent = vi.mocked(payload.sendEmail).mock.calls.filter((c) => (c[0] as { to: string }).to.includes(tag))
      expect(sent).toHaveLength(1)
      // The email names the venue record and its city.
      expect((sent[0][0] as { text: string }).text).toContain(`Big Top ${tag}, Pemberton`)
    })

    it('sets the reply-to address to the support email', async () => {
      await payload.updateGlobal({ slug: 'ticketing-settings', data: { supportEmail: 'help@cirque.test' } })
      try {
        const order = await pendingOrder()
        await completeOrder(deps(), order.id, { paymentId: 'PAY-REPLY' })
        const sent = vi.mocked(payload.sendEmail).mock.calls.map((c) => c[0] as { to: string; replyTo?: string })
        expect(sent.find((m) => m.to === order.buyerEmail)?.replyTo).toBe('help@cirque.test')
      } finally {
        await payload.updateGlobal({ slug: 'ticketing-settings', data: { supportEmail: null } })
      }
    })

    it('leaves the reply-to address out when there is no support email', async () => {
      const order = await pendingOrder()
      await completeOrder(deps(), order.id, { paymentId: 'PAY-NO-REPLY' })
      const sent = vi.mocked(payload.sendEmail).mock.calls.map((c) => c[0] as { to: string })
      const mail = sent.find((m) => m.to === order.buyerEmail)
      expect(mail).toBeTruthy()
      expect(mail).not.toHaveProperty('replyTo')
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
      expect((await payload.findByID({ collection: 'tickets', id: t.id, depth: 0 })).checkedInBy).toBe(staff.id)
      expect(await checkInTicket(payload, { code: t.code, eventId: event.id, user: staff })).toMatchObject({ result: 'already' })
      expect(await checkInTicket(payload, { code: 'ZZZZZZZZZZZZZZZZZZZZ', eventId: event.id, user: staff })).toMatchObject({ result: 'invalid' })
      expect(await checkInTicket(payload, { code: t.code, eventId: 999999, user: staff })).toMatchObject({ result: 'invalid' })
    })

    it('lets one ticket in once when two phones scan it together', async () => {
      const order = await pendingOrder()
      await completeOrder(deps(), order.id, { paymentId: 'P' })
      const [t] = await orderTickets(payload, order.id)
      const scan = () => checkInTicket(payload, { code: t.code, eventId: event.id, user: staff })
      const results = await Promise.all([scan(), scan(), scan()])
      expect(results.map((r) => r.result).sort()).toEqual(['already', 'already', 'ok'])
    })

    it('does not let unpaid held tickets in', async () => {
      const order = await pendingOrder()
      const { docs } = await payload.find({ collection: 'tickets', where: { order: { equals: order.id } } })
      expect(await checkInTicket(payload, { code: docs[0].code, eventId: event.id, user: staff })).toMatchObject({ result: 'invalid', message: 'Ticket is not paid.' })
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
      const res = await payload.find({ collection: 'orders', where: { buyerEmail: { contains: tag } }, overrideAccess: false, user: staff })
      expect(res.docs[0]).toBeTruthy()
      expect(res.docs[0].accessToken).toBeUndefined()
    })
  })
})

describe('ticketing review fixes', () => {
  const late = () => new Date(Date.now() + 30 * 60_000)

  beforeEach(async () => {
    vi.mocked(payload.sendEmail).mockClear()
    await cleanup()
    staff = await payload.create({ collection: 'users', data: { email: `door-${tag}@example.com`, password: 'pw-123456' } })
    event = await payload.create({
      collection: 'events',
      data: { title: `Review ${tag}`, date: inDays(10), category: 'club-nights', _status: 'published' },
    })
    early = await payload.create({ collection: 'ticket-tiers', data: { event: event.id, name: 'Early bird', price: 25, capacity: 2, sortOrder: 1 } })
  })

  // Leave no events behind: they would show on the homepage in the e2e run.
  afterAll(async () => {
    await cleanup()
    await payload.updateGlobal({ slug: 'ticketing-settings', data: { bookingFee: 0, maxTicketsPerOrder: 10 } })
  })

  async function order(email: string, qty = 2) {
    const res = await startCheckout(deps(), { name: 'A', email, acceptPolicy: true, eventId: event.id, quantities: { [early.id]: qty } })
    if (!res.ok) throw new Error(res.error)
    return (await payload.find({ collection: 'orders', where: { orderNumber: { equals: res.orderNumber } } })).docs[0]
  }

  it('allows one unpaid checkout per email and three per address', async () => {
    await payload.update({ collection: 'ticket-tiers', id: early.id, data: { capacity: 100 } })
    const d = deps()
    const go = (email: string, ip = '1.2.3.4') =>
      startCheckout(d, { name: 'A', email, acceptPolicy: true, eventId: event.id, quantities: { [early.id]: 1 }, ip })
    expect((await go(`${tag}-x@example.com`)).ok).toBe(true)
    expect(await go(`${tag}-x@example.com`, '9.9.9.9')).toMatchObject({ ok: false, error: expect.stringMatching(/on hold/) })
    expect((await go(`${tag}-y@example.com`)).ok).toBe(true)
    expect((await go(`${tag}-z@example.com`)).ok).toBe(true)
    expect(await go(`${tag}-w@example.com`)).toMatchObject({ ok: false })
    expect((await go(`${tag}-w@example.com`, '5.6.7.8')).ok).toBe(true)
  })

  it('expires abandoned checkouts and frees their tickets', async () => {
    const o = await order(`${tag}-a@example.com`)
    const d = deps({ now: late })
    const res = await startCheckout(d, { name: 'B', email: `${tag}-b@example.com`, acceptPolicy: true, eventId: event.id, quantities: { [early.id]: 2 } })
    expect(res.ok).toBe(true)
    expect((await payload.findByID({ collection: 'orders', id: o.id })).status).toBe('expired')
  })

  it('refunds a late payment instead of overselling when the tickets went to someone else', async () => {
    const first = await order(`${tag}-a@example.com`)
    // Hold runs out and someone else buys both tickets and pays.
    const d = deps({ now: late })
    const res = await startCheckout(d, { name: 'B', email: `${tag}-b@example.com`, acceptPolicy: true, eventId: event.id, quantities: { [early.id]: 2 } })
    if (!res.ok) throw new Error(res.error)
    const second = (await payload.find({ collection: 'orders', where: { orderNumber: { equals: res.orderNumber } } })).docs[0]
    await completeOrder(d, second.id, { paymentId: 'P-SECOND' })

    // Now the first fan's payment lands.
    await completeOrder(d, first.id, { paymentId: 'P-FIRST' })
    const after = await payload.findByID({ collection: 'orders', id: first.id })
    // 2 x $25, no booking fee in this block.
    expect(after).toMatchObject({ status: 'refunded', refundedAmount: 50 })
    expect(d.square!.refundPayment).toHaveBeenCalledWith(expect.objectContaining({ paymentId: 'P-FIRST', amount: 5000 }))
    expect(await orderTickets(payload, first.id)).toHaveLength(0)
    expect((await eventTiers(payload, event, late()))[0].taken).toBe(2)
  })

  it('honours a late payment when the tickets are still free', async () => {
    const first = await order(`${tag}-a@example.com`)
    await completeOrder(deps({ now: late }), first.id, { paymentId: 'P-LATE' })
    expect((await payload.findByID({ collection: 'orders', id: first.id })).status).toBe('paid')
    expect(await orderTickets(payload, first.id)).toHaveLength(2)
  })

  it('never oversells when two late payments race for the last tickets', async () => {
    const orders = []
    for (const who of ['a', 'b']) {
      const o = await order(`${tag}-${who}@example.com`)
      // The hold runs out, so the next fan can hold the same two tickets.
      await releaseOrder(payload, o.id)
      orders.push(o)
    }
    const d = deps({ now: late })
    await Promise.all(orders.map((o) => completeOrder(d, o.id, { paymentId: `P-${o.id}` })))

    const after = await Promise.all(orders.map((o) => payload.findByID({ collection: 'orders', id: o.id })))
    const paid = after.filter((o) => o.status === 'paid')
    const refunded = after.filter((o) => o.status === 'refunded')
    // 2 tickets and 2 in each order, so one at most gets in, and everyone else gets their money back.
    expect(paid.length).toBeLessThanOrEqual(1)
    expect(paid.length + refunded.length).toBe(2)
    expect(d.square!.refundPayment).toHaveBeenCalledTimes(refunded.length)
    for (const o of refunded) {
      expect(o.refundedAmount).toBe(50)
      expect(await orderTickets(payload, o.id)).toHaveLength(0)
    }
    expect((await eventTiers(payload, event, late()))[0].taken).toBe(paid.length * 2)
    // One email each: tickets or an apology, never both.
    expect(vi.mocked(payload.sendEmail)).toHaveBeenCalledTimes(2)
  })

  it('records refunds made in the Square Dashboard and voids fully refunded tickets', async () => {
    const o = await order(`${tag}-a@example.com`)
    await completeOrder(deps(), o.id, { paymentId: 'PAY-DASH' })
    const key = 'whsec-test'
    const url = `${siteUrl}/api/square/webhook`
    const send = (status: string, amount: number, id = 'R-1') => {
      const body = JSON.stringify({ type: 'refund.updated', data: { object: { refund: { id, status, payment_id: 'PAY-DASH', amount_money: { amount, currency: 'CAD' } } } } })
      return handleSquareWebhook(deps(), { body, signatureKey: key, notificationUrl: url, signature: createHmac('sha256', key).update(url + body).digest('base64') })
    }
    expect(await send('PENDING', 5000)).toMatchObject({ reason: 'refund pending' })
    expect(await send('COMPLETED', 2000, 'R-PART')).toMatchObject({ reason: 'partly refunded' })
    expect(await orderTickets(payload, o.id)).toHaveLength(2)
    expect(await send('COMPLETED', 3000)).toMatchObject({ reason: 'refunded' })
    expect(await send('COMPLETED', 3000)).toMatchObject({ reason: 'refund already counted' })
    const after = await payload.findByID({ collection: 'orders', id: o.id })
    expect(after).toMatchObject({ status: 'refunded', refundedAmount: 50 })
    expect(await orderTickets(payload, o.id)).toHaveLength(0)
  })

  it('counts a refund once when Square delivers it twice at the same moment', async () => {
    const o = await order(`${tag}-a@example.com`)
    await completeOrder(deps(), o.id, { paymentId: 'PAY-TWICE' })
    const key = 'whsec-test'
    const url = `${siteUrl}/api/square/webhook`
    const send = (id: string, type = 'refund.updated') => {
      const body = JSON.stringify({ type, data: { object: { refund: { id, status: 'COMPLETED', payment_id: 'PAY-TWICE', amount_money: { amount: 1000, currency: 'CAD' } } } } })
      return handleSquareWebhook(deps(), { body, signatureKey: key, notificationUrl: url, signature: createHmac('sha256', key).update(url + body).digest('base64') })
    }
    // The same refund twice (a retry alongside refund.created), plus a different refund at once.
    const results = await Promise.all([send('R-DUP'), send('R-DUP', 'refund.created'), send('R-OTHER')])
    expect(results.filter((r) => r.reason === 'partly refunded')).toHaveLength(2)
    expect(results.filter((r) => r.reason === 'refund already counted')).toHaveLength(1)
    const after = await payload.findByID({ collection: 'orders', id: o.id })
    expect(after).toMatchObject({ status: 'paid', refundedAmount: 20 })
    expect(after.refund?.seenIds?.split(',').sort()).toEqual(['R-DUP', 'R-OTHER'])
    expect(await orderTickets(payload, o.id)).toHaveLength(2)
  })

  it('finishes voiding tickets when Square retries a refund that was cut off halfway', async () => {
    const o = await order(`${tag}-a@example.com`)
    await completeOrder(deps(), o.id, { paymentId: 'PAY-CUT' })
    // As if an earlier delivery counted the full refund, then stopped before voiding the tickets.
    await payload.update({
      collection: 'orders',
      id: o.id,
      overrideAccess: true,
      data: { status: 'refunded', refundedAmount: 50, refund: { refundId: 'R-CUT', status: 'COMPLETED', seenIds: 'R-CUT' } },
    })
    expect(await orderTickets(payload, o.id)).toHaveLength(2)
    const key = 'whsec-test'
    const url = `${siteUrl}/api/square/webhook`
    const body = JSON.stringify({ type: 'refund.updated', data: { object: { refund: { id: 'R-CUT', status: 'COMPLETED', payment_id: 'PAY-CUT', amount_money: { amount: 5000, currency: 'CAD' } } } } })
    const res = await handleSquareWebhook(deps(), { body, signatureKey: key, notificationUrl: url, signature: createHmac('sha256', key).update(url + body).digest('base64') })
    expect(res).toMatchObject({ reason: 'refund already counted' })
    expect(await orderTickets(payload, o.id)).toHaveLength(0)
    expect(await payload.findByID({ collection: 'orders', id: o.id })).toMatchObject({ refundedAmount: 50 })
  })

  it('keeps the last promo use from going to two people at once', async () => {
    await payload.update({ collection: 'ticket-tiers', id: early.id, data: { capacity: 100 } })
    await payload.create({ collection: 'promo-codes', data: { code: 'INTONCE', discountType: 'percent', amount: 10, maxUses: 1 } })
    const d = deps()
    const results = await Promise.all(
      [0, 1, 2].map((i) =>
        startCheckout(d, { name: 'A', email: `${tag}-p${i}@example.com`, acceptPolicy: true, eventId: event.id, quantities: { [early.id]: 1 }, promoCode: 'INTONCE' }),
      ),
    )
    const won = results.filter((r) => r.ok).length
    expect(won).toBeLessThanOrEqual(1)
    for (const r of results) if (!r.ok) expect(r).toMatchObject({ field: 'promoCode', error: 'That code has been fully used.' })
    // If all three were turned away, the use isn't lost: the next person gets it, and only them.
    const next = await startCheckout(d, { name: 'A', email: `${tag}-next@example.com`, acceptPolicy: true, eventId: event.id, quantities: { [early.id]: 1 }, promoCode: 'INTONCE' })
    expect(next.ok).toBe(won === 0)
  })

  it('hides inactive tiers from the public', async () => {
    await payload.create({ collection: 'ticket-tiers', data: { event: event.id, name: 'Secret', price: 1, capacity: 1, active: false } })
    const pub = await payload.find({ collection: 'ticket-tiers', where: { event: { equals: event.id } }, overrideAccess: false })
    expect(pub.docs.map((t) => t.name)).toEqual(['Early bird'])
  })

  it('gives door staff check-in only', async () => {
    const door = await payload.create({ collection: 'users', data: { email: `scan-${tag}@example.com`, password: 'pw-123456', role: 'door' } })
    const o = await order(`${tag}-a@example.com`)
    await completeOrder(deps(), o.id, { paymentId: 'P' })
    const [t] = await orderTickets(payload, o.id)
    expect(await checkInTicket(payload, { code: t.code, eventId: event.id, user: door })).toMatchObject({ result: 'ok' })
    await expect(payload.find({ collection: 'orders', overrideAccess: false, user: door })).rejects.toThrow()
    await expect(
      payload.update({ collection: 'events', id: event.id, data: { title: 'hacked' }, overrideAccess: false, user: door }),
    ).rejects.toThrow()
    await expect(
      payload.update({ collection: 'users', id: door.id, data: { role: 'admin' }, overrideAccess: false, user: door }),
    ).resolves.toMatchObject({ role: 'door' })
  })
})
