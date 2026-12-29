import { afterEach, describe, expect, it, vi } from 'vitest'

import { createSquareClient, orderBody, verifySquareSignature, type CheckoutInput } from '@/lib/ticketing/square'
import { squareTotals } from '../../helpers/squareTotals'
import { CARD_DECLINED, CARD_OK, CARD_REPLY_LOST, createStandInSquare, orderTotals } from '../../helpers/standIn/square'

// The e2e checkout tests are only as good as this stand-in, so check that it says no when Square would.
const settings = { accessToken: 'key', locationId: 'L1', signatureKey: 'sign', notificationUrl: 'http://localhost/hook', webhookDelayMs: 0 }
const input: CheckoutInput = {
  orderNumber: 'CQ-1',
  idempotencyKey: 'order-1',
  lines: [{ name: 'Early', quantity: 2, unitPrice: 1995 }, { name: 'Late', quantity: 1, unitPrice: 3000 }],
  discount: { name: 'Promo', amount: 701 },
  bookingFee: { perTicket: 100, tickets: 3 },
  gstRate: 5,
  buyerEmail: 'fan@example.com',
}

function setup() {
  const standIn = createStandInSquare(settings)
  const hooks: Array<{ body: string; signature: string }> = []
  vi.stubGlobal('fetch', async (_: string, init: { body: string; headers: Record<string, string> }) => {
    hooks.push({ body: init.body, signature: init.headers['x-square-hmacsha256-signature'] })
    return new Response()
  })
  const client = (accessToken = 'key', locationId = 'L1') =>
    createSquareClient({
      accessToken,
      locationId,
      environment: 'sandbox',
      url: 'http://stand-in',
      fetch: (async (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => {
        const res = standIn.handle({ method: init.method, path: new URL(url).pathname, authorization: init.headers.Authorization, body: init.body && JSON.parse(init.body) })
        return Response.json(res.body, { status: res.status })
      }) as unknown as typeof fetch,
    })
  const pay = (order: { squareOrderId: string; total: number }, sourceId: string, key = sourceId, amount = order.total) =>
    client().createPayment({ sourceId, idempotencyKey: key, amount, squareOrderId: order.squareOrderId, orderNumber: 'CQ-1', buyerEmail: 'fan@example.com' })
  return { standIn, hooks, client, pay }
}
afterEach(() => vi.unstubAllGlobals())

describe('the stand-in Square', () => {
  it('adds an order up like the other tests do, from what was actually sent', () => {
    for (const change of [{}, { gstRate: null }, { discount: null }, { bookingFee: null }]) {
      const order = { ...input, ...change }
      expect(orderTotals(orderBody(order, 'L1') as never)).toEqual(squareTotals(order))
    }
  })

  it('refuses a wrong key or location', async () => {
    const { client } = setup()
    await expect(client('wrong').createOrder(input)).rejects.toMatchObject({ status: 401 })
    await expect(client('key', 'L2').createOrder(input)).rejects.toMatchObject({ status: 404 })
  })

  it('takes one payment, for exactly the order total', async () => {
    const { client, pay, standIn } = setup()
    const order = await client().createOrder(input)
    await expect(pay(order, CARD_OK, 'short', order.total - 1)).rejects.toMatchObject({ status: 400 })
    await expect(pay(order, CARD_DECLINED)).rejects.toMatchObject({ status: 402 })
    await expect(pay(order, 'made-up')).rejects.toMatchObject({ status: 404 })
    const paid = await pay(order, CARD_OK, 'k1')
    expect(paid.processing_fee).toBeUndefined()
    expect((await pay(order, CARD_OK, 'k1')).id).toBe(paid.id)
    await expect(pay(order, CARD_OK, 'k2')).rejects.toMatchObject({ status: 400 })
    expect(standIn.history('CQ-1').payments).toHaveLength(1)
  })

  it('charges the card even when the reply is lost', async () => {
    const { client, pay, standIn } = setup()
    const order = await client().createOrder(input)
    await expect(pay(order, CARD_REPLY_LOST)).rejects.toMatchObject({ status: 504 })
    expect(standIn.history('CQ-1').payments).toHaveLength(1)
  })

  it('never refunds more than was paid', async () => {
    const { client, pay } = setup()
    const order = await client().createOrder(input)
    const { id } = await pay(order, CARD_OK)
    const refund = (amount: number, idempotencyKey: string) => client().refundPayment({ paymentId: id, amount, idempotencyKey, reason: 'x' })
    expect(await refund(order.total - 100, 'a')).toMatchObject({ status: 'PENDING' })
    await expect(refund(101, 'b')).rejects.toMatchObject({ status: 400 })
    await refund(100, 'c')
  })

  it('signs its messages the way the site checks them', async () => {
    const { client, pay, hooks } = setup()
    const { id } = await pay(await client().createOrder(input), CARD_OK)
    const mine = () => hooks.filter((h) => h.body.includes(id))
    await vi.waitFor(() => expect(mine()).toHaveLength(2))
    const updated = mine()[1]
    expect(await verifySquareSignature({ ...updated, signatureKey: 'sign', notificationUrl: 'http://localhost/hook' })).toBe(true)
    expect(JSON.parse(updated.body)).toMatchObject({ type: 'payment.updated', data: { object: { payment: { status: 'COMPLETED' } } } })
  })
})
