// @vitest-environment node
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import type { Event, Merch, TicketTier } from '@/payload-types'
import { applyMerchPayment, findMerchOrderByToken, refundMerchOrder, startMerchCheckout } from '@/lib/merch/service'
import { shopProducts } from '@/lib/merch/stock'
import { completeOrder, findOrderByToken, orderTickets, payOrder, refundOrder, startCheckout, type TicketingDeps } from '@/lib/ticketing/service'
import type { SquareClient } from '@/lib/ticketing/square'
import { squareTotals } from '../helpers/squareTotals'

/** The money checks between the site and Square: what we ask for, what we accept and what we give back. */
let payload: Payload
let event: Event
let tier: TicketTier
let tee: Merch
let fan = 0
const tag = `pay-${Date.now()}`

function deps() {
  const square = {
    createOrder: vi.fn(async (i) => ({ squareOrderId: `SQ-${i.orderNumber}`, ...squareTotals(i) })),
    createPayment: vi.fn(async (i) => ({
      id: `PAY-${i.orderNumber}`,
      status: 'COMPLETED',
      order_id: i.squareOrderId,
      amount_money: { amount: i.amount, currency: 'CAD' },
    })),
    refundPayment: vi.fn(async () => ({ id: 'R1', status: 'PENDING' })),
  }
  return { square, d: { payload, square: square as unknown as SquareClient, mode: 'sandbox', siteUrl: 'https://cirque.test' } as TicketingDeps }
}

const buyTickets = (d: TicketingDeps, quantity = 2, promoCode?: string) =>
  startCheckout(d, { eventId: event.id, quantities: { [tier.id]: quantity }, name: 'Ada', email: `${tag}-${fan++}@example.com`, acceptPolicy: true, promoCode })
const buyMerch = (d: TicketingDeps, quantity = 1) =>
  startMerchCheckout(d, {
    cart: [{ productId: String(tee.id), size: 'M', quantity }],
    name: 'Ada',
    email: `${tag}-${fan++}@example.com`,
    delivery: 'pickup',
    pickupEventId: String(event.id),
    acceptPolicy: true,
  })
async function heldTickets(d: TicketingDeps) {
  const res = await buyTickets(d)
  if (!res.ok || res.next !== 'pay') throw new Error('expected a hold')
  return res
}
async function heldMerch(d: TicketingDeps) {
  const res = await buyMerch(d)
  if (!res.ok) throw new Error(res.error)
  return res
}
const gst = (enabled: boolean) => payload.updateGlobal({ slug: 'ticketing-settings', data: { gst: { enabled, rate: 5 } } })

async function cleanup() {
  const { docs } = await payload.find({ collection: 'events', where: { title: { contains: tag } }, depth: 0 })
  await payload.delete({ collection: 'merch-orders', where: { buyerEmail: { contains: tag } }, overrideAccess: true })
  for (const e of docs) {
    await payload.delete({ collection: 'tickets', where: { event: { equals: e.id } }, overrideAccess: true })
    await payload.delete({ collection: 'orders', where: { event: { equals: e.id } }, overrideAccess: true })
    await payload.delete({ collection: 'ticket-tiers', where: { event: { equals: e.id } } })
  }
  await payload.delete({ collection: 'merch', where: { name: { contains: tag } } })
  await payload.delete({ collection: 'promo-codes', where: { code: { equals: 'PAYFIVE' } } })
  await payload.delete({ collection: 'events', where: { title: { contains: tag } } })
}

describe('money checks with Square', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    vi.spyOn(payload, 'sendEmail').mockResolvedValue(undefined as never)
    await payload.updateGlobal({ slug: 'feature-flags', data: { enabled: ['merchShop'] } })
    await payload.updateGlobal({ slug: 'ticketing-settings', data: { bookingFee: 1, maxTicketsPerOrder: 6, holdMinutes: 15 } })
  })
  beforeEach(async () => {
    await cleanup()
    await gst(false)
    event = await payload.create({
      collection: 'events',
      data: { title: `Night ${tag}`, date: new Date(Date.now() + 5 * 864e5).toISOString(), category: 'club-nights', _status: 'published' },
    })
    tier = await payload.create({ collection: 'ticket-tiers', data: { event: event.id, name: 'GA', price: 25, capacity: 50 } })
    tee = await payload.create({ collection: 'merch', data: { name: `Tee ${tag}`, price: 40, available: true, stock: [{ size: 'M', quantity: 20 }] } })
  })
  afterAll(async () => {
    vi.unstubAllEnvs()
    await cleanup()
    await payload.updateGlobal({ slug: 'ticketing-settings', data: { bookingFee: 0, maxTicketsPerOrder: 10, gst: { enabled: false, rate: 5 } } })
    await payload.updateGlobal({ slug: 'feature-flags', data: { enabled: [] } })
  })

  it('sends Square the promo discount and GST, and charges what Square works out', async () => {
    await gst(true)
    await payload.create({ collection: 'promo-codes', data: { code: 'PAYFIVE', discountType: 'fixed', amount: 5 } })
    const { d, square } = deps()
    const res = await buyTickets(d, 2, 'PAYFIVE')
    // 2 x $25, less $5, plus 2 x $1 booking fee = $47, plus 5% GST.
    expect(res).toMatchObject({ ok: true, next: 'pay', total: 4935 })
    expect(square.createOrder.mock.calls[0][0]).toMatchObject({ discount: { name: 'Promo PAYFIVE', amount: 500 }, gstRate: 5 })
    if (!res.ok || res.next !== 'pay') return expect.unreachable()
    await payOrder(d, { token: res.token, sourceId: 'cnon:ok' })
    expect(square.createPayment.mock.calls[0][0].amount).toBe(4935)
    expect(await findOrderByToken(payload, res.token)).toMatchObject({ status: 'paid', discount: 5, gst: 2.35, total: 49.35 })
  })

  it('adds GST to merch', async () => {
    await gst(true)
    const { d, square } = deps()
    expect(await buyMerch(d)).toMatchObject({ ok: true, total: 4200 })
    expect(square.createOrder.mock.calls[0][0].gstRate).toBe(5)
  })

  it('stops the checkout, and gives everything back, when Square asks for a different total', async () => {
    const { d, square } = deps()
    square.createOrder.mockImplementation(async (i) => ({ squareOrderId: 'SQ-ODD', total: squareTotals(i).total + 500, tax: 0 }))
    expect(await buyTickets(d)).toMatchObject({ ok: false, error: expect.stringContaining("couldn't reach the payment system") })
    expect(await buyMerch(d)).toMatchObject({ ok: false, error: expect.stringContaining("couldn't reach the payment system") })
    const held = await payload.count({ collection: 'tickets', where: { and: [{ tier: { equals: tier.id } }, { status: { equals: 'held' } }] } })
    expect(held.totalDocs).toBe(0)
    expect((await shopProducts(payload, [tee]))[0].sizes).toEqual([{ size: 'M', left: 20 }])
  })

  it('limits how much one order can hold', async () => {
    const { d } = deps()
    expect(await buyTickets(d, 7)).toMatchObject({ ok: false, field: 'quantities', error: 'You can buy up to 6 tickets per order.' })
    expect(await buyTickets(d, 6)).toMatchObject({ ok: true })
  })

  it('does not count a payment in another currency or at another Square location', async () => {
    vi.stubEnv('SQUARE_LOCATION_ID', 'OURS')
    const { d, square } = deps()
    const pay = square.createPayment.getMockImplementation()!
    for (const odd of [{ amount_money: { amount: 999_999, currency: 'USD' } }, { location_id: 'SOMEWHERE-ELSE' }]) {
      const tickets = await heldTickets(d)
      square.createPayment.mockImplementationOnce(async (i) => ({ ...(await pay(i)), ...odd }) as never)
      await payOrder(d, { token: tickets.token, sourceId: 'cnon:ok' })
      expect((await findOrderByToken(payload, tickets.token))!.status).toBe('pending')

      const merch = await heldMerch(d)
      const payment = { ...(await pay({ orderNumber: merch.orderNumber, squareOrderId: `SQ-${merch.orderNumber}`, amount: merch.total })), ...odd }
      await applyMerchPayment(d, payment as never)
      expect((await findMerchOrderByToken(payload, merch.token))!.status).toBe('pending')
    }
    vi.unstubAllEnvs()
  })

  it.each(['PENDING', 'APPROVED', 'CANCELED'])('issues nothing for a payment of the right amount that is still %s', async (status) => {
    const { d, square } = deps()
    const pay = square.createPayment.getMockImplementation()!
    const tickets = await heldTickets(d)
    square.createPayment.mockImplementationOnce(async (i) => ({ ...(await pay(i)), status }))
    await payOrder(d, { token: tickets.token, sourceId: 'cnon:ok' })
    const order = (await findOrderByToken(payload, tickets.token))!
    expect(order.status).toBe('pending')
    expect(await orderTickets(payload, order.id)).toHaveLength(0)

    const merch = await heldMerch(d)
    await applyMerchPayment(d, { id: 'PAY-M', status: status as 'PENDING', order_id: `SQ-${merch.orderNumber}`, amount_money: { amount: merch.total, currency: 'CAD' } })
    expect((await findMerchOrderByToken(payload, merch.token))!.status).toBe('pending')
  })

  it('uses the same key when one card is tried again after a dropped connection, so Square charges it once', async () => {
    const { d, square } = deps()
    const hold = await heldTickets(d)
    square.createPayment.mockRejectedValueOnce(new TypeError('fetch failed'))
    expect(await payOrder(d, { token: hold.token, sourceId: 'cnon:same' })).toMatchObject({ ok: false })
    expect(await payOrder(d, { token: hold.token, sourceId: 'cnon:same' })).toMatchObject({ ok: true })
    const [first, second] = square.createPayment.mock.calls.map(([i]) => i.idempotencyKey)
    expect(first).toContain(hold.orderNumber)
    expect(second).toBe(first)
  })

  it('refunds only what is left after an earlier part refund', async () => {
    const { d, square } = deps()
    const hold = await heldTickets(d)
    await payOrder(d, { token: hold.token, sourceId: 'cnon:ok' })
    const { id } = (await findOrderByToken(payload, hold.token))!
    await payload.update({ collection: 'orders', id, data: { refundedAmount: 20 }, overrideAccess: true })
    expect(await refundOrder(d, id, 'Cancelled')).toMatchObject({ ok: true })
    expect(square.refundPayment).toHaveBeenCalledWith(expect.objectContaining({ amount: 3200 }))
    expect((await payload.findByID({ collection: 'orders', id })).refundedAmount).toBe(52)
  })

  it.each(['REJECTED', 'FAILED'])('leaves the order alone when Square answers a refund with %s', async (status) => {
    const { d, square } = deps()
    square.refundPayment.mockResolvedValue({ id: 'R-NO', status })
    const refused = { ok: false, error: 'Square refused the refund. Check the payment in Square.' }

    const tickets = await heldTickets(d)
    const order = (await findOrderByToken(payload, tickets.token))!
    await completeOrder(d, order.id, { paymentId: 'PAY-NO' })
    expect(await refundOrder(d, order.id, 'Cancelled')).toEqual(refused)
    expect(await payload.findByID({ collection: 'orders', id: order.id })).toMatchObject({ status: 'paid' })
    expect(await orderTickets(payload, order.id)).toHaveLength(2)

    const merch = await heldMerch(d)
    const merchOrder = (await findMerchOrderByToken(payload, merch.token))!
    await applyMerchPayment(d, { id: 'PAY-M', status: 'COMPLETED', order_id: `SQ-${merch.orderNumber}`, amount_money: { amount: merch.total, currency: 'CAD' } })
    expect(await refundMerchOrder(d, merchOrder.id, 'Faulty')).toEqual(refused)
    expect((await findMerchOrderByToken(payload, merch.token))!.status).toBe('paid')
  })
})
