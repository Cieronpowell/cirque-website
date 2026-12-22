import { createHmac } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'

import {
  cardErrorMessage,
  createSquareClient,
  paymentLinkBody,
  processingFeeOf,
  SQUARE_VERSION,
  SquareError,
  splitDiscount,
  verifySquareSignature,
  type CheckoutInput,
} from '@/lib/ticketing/square'

const input: CheckoutInput = {
  orderNumber: 'CQ-ABC234',
  idempotencyKey: 'key-1',
  lines: [
    { name: 'Night Circus – Early bird', quantity: 2, unitPrice: 2500 },
    { name: 'Night Circus – Tier 1', quantity: 0, unitPrice: 3000 },
  ],
  discount: { name: 'Promo CIRQUE10', amount: 500 },
  bookingFee: { perTicket: 100, tickets: 2 },
  gstRate: 5,
  buyerEmail: 'fan@example.com',
  redirectUrl: 'https://cirque.example/tickets/order/TOKEN',
}

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

describe('paymentLinkBody', () => {
  it('builds CAD line items, skipping empty tiers, with a booking fee line', () => {
    const body = paymentLinkBody(input, 'LOC1')
    expect(body.order.location_id).toBe('LOC1')
    expect(body.order.reference_id).toBe('CQ-ABC234')
    expect(body.order.line_items).toHaveLength(2)
    expect(body.order.line_items[0]).toMatchObject({
      quantity: '2',
      base_price_money: { amount: 2500, currency: 'CAD' },
      applied_discounts: [{ discount_uid: 'promo-0' }],
    })
    expect(body.order.line_items[1]).toMatchObject({ name: 'Booking fee', quantity: '2' })
    expect(body.order.line_items[1]).not.toHaveProperty('applied_discounts')
    expect(body.order.discounts?.[0]).toMatchObject({ type: 'FIXED_AMOUNT', amount_money: { amount: 500 } })
    expect(body.order.taxes?.[0]).toMatchObject({ name: 'GST', percentage: '5' })
    expect(body.pre_populated_data.buyer_email).toBe('fan@example.com')
    expect(body.checkout_options.redirect_url).toBe(input.redirectUrl)
  })

  it('leaves out discounts, taxes and fees that are not in use', () => {
    const body = paymentLinkBody({ ...input, discount: null, bookingFee: null, gstRate: 0 }, 'LOC1')
    expect(body.order.discounts).toBeUndefined()
    expect(body.order.taxes).toBeUndefined()
    expect(body.order.line_items).toHaveLength(1)
  })
})

describe('splitDiscount', () => {
  it('splits a discount across lines so the parts add up exactly', () => {
    expect(splitDiscount([2000, 4000], 500)).toEqual([166, 334])
    expect(splitDiscount([2000, 4000], 500).reduce((a, b) => a + b)).toBe(500)
    expect(splitDiscount([999, 999, 999], 100).reduce((a, b) => a + b)).toBe(100)
  })
  it('never discounts a line below zero or more than the order', () => {
    expect(splitDiscount([2000, 4000], 9000)).toEqual([2000, 4000])
    expect(splitDiscount([0, 3000], 500)).toEqual([0, 500])
    expect(splitDiscount([2000], 0)).toEqual([0])
  })
})

describe('paymentLinkBody with several tiers', () => {
  it('gives each ticket line its own share of the promo, once', () => {
    const body = paymentLinkBody(
      {
        ...input,
        lines: [
          { name: 'GA', quantity: 1, unitPrice: 2000 },
          { name: 'VIP', quantity: 1, unitPrice: 4000 },
        ],
        discount: { name: 'Promo FIVE', amount: 500 },
      },
      'LOC1',
    )
    const discounts = body.order.discounts!
    expect(discounts.map((d) => d.amount_money.amount)).toEqual([166, 334])
    expect(discounts.reduce((n, d) => n + d.amount_money.amount, 0)).toBe(500)
    expect(body.order.line_items[0].applied_discounts).toEqual([{ discount_uid: 'promo-0' }])
    expect(body.order.line_items[1].applied_discounts).toEqual([{ discount_uid: 'promo-1' }])
  })
})

describe('createSquareClient', () => {
  it('creates a payment link against the sandbox with the pinned API version', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(200, {
        payment_link: { id: 'PL1', url: 'https://square.link/u/x', order_id: 'SQO1' },
        related_resources: { orders: [{ total_money: { amount: 5460 }, total_tax_money: { amount: 260 } }] },
      }),
    )
    const sq = createSquareClient({ accessToken: 'tok', locationId: 'LOC1', environment: 'sandbox', fetch: fetchMock })
    const res = await sq.createPaymentLink(input)
    expect(res).toEqual({ paymentLinkId: 'PL1', url: 'https://square.link/u/x', squareOrderId: 'SQO1', total: 5460, tax: 260 })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://connect.squareupsandbox.com/v2/online-checkout/payment-links')
    expect(init.headers['Square-Version']).toBe(SQUARE_VERSION)
    expect(init.headers.Authorization).toBe('Bearer tok')
  })

  it('uses the production host and surfaces Square errors', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(400, { errors: [{ detail: 'Bad location' }] }))
    const sq = createSquareClient({ accessToken: 't', locationId: 'L', environment: 'production', fetch: fetchMock })
    await expect(sq.getPayment('P1')).rejects.toMatchObject({ name: 'SquareError', status: 400, message: 'Bad location' })
    expect(fetchMock.mock.calls[0][0]).toBe('https://connect.squareup.com/v2/payments/P1')
    expect(new SquareError('x', 500)).toBeInstanceOf(Error)
  })

  it('reads an order to find its payment', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { order: { id: 'O1', state: 'OPEN', tenders: [{ payment_id: 'P9' }] } }))
    const sq = createSquareClient({ accessToken: 't', locationId: 'L', environment: 'sandbox', fetch: fetchMock })
    await expect(sq.getOrder('O1')).resolves.toMatchObject({ tenders: [{ payment_id: 'P9' }] })
    expect(fetchMock.mock.calls[0][0]).toBe('https://connect.squareupsandbox.com/v2/orders/O1')
  })

  it('refunds a payment in CAD', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { refund: { id: 'R1', status: 'PENDING' } }))
    const sq = createSquareClient({ accessToken: 't', locationId: 'L', environment: 'sandbox', fetch: fetchMock })
    await expect(sq.refundPayment({ paymentId: 'P1', amount: 3000, idempotencyKey: 'r1', reason: 'Event cancelled' })).resolves.toEqual({
      id: 'R1',
      status: 'PENDING',
    })
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
      payment_id: 'P1',
      amount_money: { amount: 3000, currency: 'CAD' },
    })
  })
})

describe('paying on our own page', () => {
  it('creates the Square order with the same lines as a payment link, and reads its total', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(200, { order: { id: 'SQO2', total_money: { amount: 5460 }, total_tax_money: { amount: 260 } } }),
    )
    const sq = createSquareClient({ accessToken: 't', locationId: 'LOC1', environment: 'sandbox', fetch: fetchMock })
    await expect(sq.createOrder(input)).resolves.toEqual({ squareOrderId: 'SQO2', total: 5460, tax: 260 })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://connect.squareupsandbox.com/v2/orders')
    const body = JSON.parse(init.body)
    expect(body.idempotency_key).toBe('key-1')
    expect(body.order).toEqual(JSON.parse(JSON.stringify(paymentLinkBody(input, 'LOC1').order)))
  })

  it('charges a card token against the order, completing it straight away', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { payment: { id: 'P1', status: 'COMPLETED' } }))
    const sq = createSquareClient({ accessToken: 't', locationId: 'LOC1', environment: 'production', fetch: fetchMock })
    await sq.createPayment({
      sourceId: 'cnon:abc',
      idempotencyKey: 'pay-1',
      amount: 5460,
      squareOrderId: 'SQO2',
      orderNumber: 'CQ-ABC234',
      buyerEmail: 'fan@example.com',
    })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://connect.squareup.com/v2/payments')
    expect(JSON.parse(init.body)).toEqual({
      idempotency_key: 'pay-1',
      source_id: 'cnon:abc',
      amount_money: { amount: 5460, currency: 'CAD' },
      order_id: 'SQO2',
      location_id: 'LOC1',
      autocomplete: true,
      buyer_email_address: 'fan@example.com',
      reference_id: 'CQ-ABC234',
      note: 'The Cirque order CQ-ABC234',
    })
  })

  it('turns Square card errors into plain messages', () => {
    const err = (code: string) => new SquareError('x', 402, [{ code }])
    expect(cardErrorMessage(err('GENERIC_DECLINE'))).toBe('Your card was declined. Please try another card.')
    expect(cardErrorMessage(err('CVV_FAILURE'))).toMatch(/security code/)
    expect(cardErrorMessage(err('ADDRESS_VERIFICATION_FAILURE'))).toMatch(/postal code/)
    expect(cardErrorMessage(err('INVALID_EXPIRATION'))).toMatch(/expiry/)
    expect(cardErrorMessage(err('INSUFFICIENT_FUNDS'))).toMatch(/insufficient funds/)
    expect(cardErrorMessage(new Error('network'))).toBe('The payment did not go through. Please try again.')
  })
})

describe('processingFeeOf', () => {
  it('adds up Square fees and treats missing as zero', () => {
    expect(processingFeeOf({ id: 'p', status: 'COMPLETED' })).toBe(0)
    expect(
      processingFeeOf({
        id: 'p',
        status: 'COMPLETED',
        processing_fee: [{ amount_money: { amount: 120, currency: 'CAD' } }, { amount_money: { amount: 30, currency: 'CAD' } }],
      }),
    ).toBe(150)
  })
})

describe('verifySquareSignature', () => {
  const key = 'sig-key'
  const url = 'https://cirque.example/api/square/webhook'
  const body = '{"type":"payment.updated"}'
  const good = createHmac('sha256', key).update(url + body).digest('base64')

  it('accepts a correct signature', async () => {
    await expect(verifySquareSignature({ signature: good, signatureKey: key, notificationUrl: url, body })).resolves.toBe(true)
  })

  it('rejects a wrong, missing or tampered signature', async () => {
    await expect(verifySquareSignature({ signature: null, signatureKey: key, notificationUrl: url, body })).resolves.toBe(false)
    await expect(verifySquareSignature({ signature: good, signatureKey: '', notificationUrl: url, body })).resolves.toBe(false)
    await expect(verifySquareSignature({ signature: good, signatureKey: key, notificationUrl: url, body: body + ' ' })).resolves.toBe(false)
    await expect(verifySquareSignature({ signature: good, signatureKey: key, notificationUrl: url + '/', body })).resolves.toBe(false)
  })
})
