// @vitest-environment node
import { createHmac } from 'node:crypto'
import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import type { Event, Merch } from '@/payload-types'
import {
  completeMerchOrder,
  findMerchOrderByToken,
  payMerchOrder,
  refundMerchOrder,
  releaseMerchOrder,
  setHandover,
  startMerchCheckout,
  swapSize,
  syncMerchOrder,
  type MerchCheckoutInput,
} from '@/lib/merch/service'
import { shopProducts } from '@/lib/merch/stock'
import { accountingReport } from '@/lib/ticketing/accounting'
import { handleSquareWebhook, type TicketingDeps } from '@/lib/ticketing/service'
import { SquareError, type SquareClient } from '@/lib/ticketing/square'
import { squareTotals } from '../helpers/squareTotals'

let payload: Payload
let event: Event
let tee: Merch
let fan = 0
const tag = `merch-${Date.now()}`
const siteUrl = 'https://cirque.test'
const later = (min: number) => () => new Date(Date.now() + min * 60_000)

type Mocked = { [K in keyof SquareClient]: ReturnType<typeof vi.fn> }
const fakeSquare = () =>
  ({
    createOrder: vi.fn(async (i) => ({ squareOrderId: `SQ-${i.orderNumber}`, ...squareTotals(i) })),
    createPayment: vi.fn(async (i) => ({
      id: `PAY-${i.orderNumber}`,
      status: 'COMPLETED',
      order_id: i.squareOrderId,
      amount_money: { amount: i.amount, currency: 'CAD' },
      processing_fee: [{ amount_money: { amount: 254, currency: 'CAD' } }],
    })),
    getOrder: vi.fn(),
    getPayment: vi.fn(),
    refundPayment: vi.fn(async () => ({ id: `R-${fan}`, status: 'PENDING' })),
  }) as unknown as Mocked

function deps(over: Partial<TicketingDeps> = {}) {
  const square = fakeSquare()
  return { square, d: { payload, square: square as unknown as SquareClient, mode: 'sandbox', siteUrl, ...over } as TicketingDeps }
}

const line = (size: string, quantity: number, product = tee) => ({ productId: String(product.id), size, quantity })
const input = (cart: unknown, over: Partial<MerchCheckoutInput> = {}): MerchCheckoutInput => ({
  cart,
  name: 'Ada Lovelace',
  email: `${tag}-${fan++}@example.com`,
  delivery: 'pickup',
  pickupEventId: String(event.id),
  acceptPolicy: true,
  ...over,
})

async function hold(d: TicketingDeps, quantity = 1, over: Partial<MerchCheckoutInput> = {}) {
  const res = await startMerchCheckout(d, input([line('M', quantity)], over))
  if (!res.ok) throw new Error(res.error)
  return res
}
const orderOf = async (token: string) => (await findMerchOrderByToken(payload, token))!
const leftM = async () => (await shopProducts(payload, [tee]))[0].sizes.find((s) => s.size === 'M')!.left
const sentTo = () => vi.mocked(payload.sendEmail).mock.calls.map((c) => c[0] as { to: string; subject: string; text: string })

async function cleanup() {
  await payload.delete({ collection: 'merch-orders', where: { buyerEmail: { contains: tag } }, overrideAccess: true })
  await payload.delete({ collection: 'merch', where: { name: { contains: tag } } })
  await payload.delete({ collection: 'events', where: { title: { contains: tag } } })
  await payload.delete({ collection: 'users', where: { email: { contains: tag } } })
}

describe('merch shop', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    vi.spyOn(payload, 'sendEmail').mockResolvedValue(undefined as never)
    await payload.updateGlobal({ slug: 'ticketing-settings', data: { holdMinutes: 10, gst: { enabled: false, rate: 5 } } })
  })
  beforeEach(async () => {
    vi.mocked(payload.sendEmail).mockClear()
    await cleanup()
    await payload.updateGlobal({ slug: 'feature-flags', data: { enabled: ['merchShop'] } })
    await payload.updateGlobal({ slug: 'merch-settings', data: { shippingEnabled: false, shippingPrice: 15 } })
    event = await payload.create({
      collection: 'events',
      data: { title: `Night ${tag}`, date: new Date(Date.now() + 5 * 864e5).toISOString(), category: 'club-nights', _status: 'published' },
    })
    tee = await payload.create({
      collection: 'merch',
      data: { name: `Tee ${tag}`, price: 40, available: true, stock: [{ size: 'S', quantity: 0 }, { size: 'M', quantity: 3 }] },
    })
  })
  afterAll(async () => {
    await cleanup()
    await payload.updateGlobal({ slug: 'merch-settings', data: { shippingEnabled: false, shippingPrice: 0 } })
    await payload.updateGlobal({ slug: 'feature-flags', data: { enabled: [] } })
  })

  it('holds the stock, then sells it once and emails the buyer', async () => {
    const { d, square } = deps()
    const res = await hold(d, 2)
    expect(res).toMatchObject({ total: 8000, token: expect.stringMatching(/^[A-Z2-9]{32}$/) })
    expect(square.createOrder.mock.calls[0][0].lines).toEqual([{ name: `Tee ${tag} (M)`, quantity: 2, unitPrice: 4000 }])
    expect(await leftM()).toBe(1)

    expect(await payMerchOrder(d, { token: res.token, sourceId: 'cnon:ok' })).toEqual({ ok: true, redirectUrl: `${siteUrl}/merch/order/${res.token}` })
    expect(await payMerchOrder(d, { token: res.token, sourceId: 'cnon:ok' })).toMatchObject({ ok: true })
    expect(square.createPayment).toHaveBeenCalledTimes(1)
    const order = await orderOf(res.token)
    expect(order).toMatchObject({ status: 'paid', handover: 'waiting', total: 80, processingFee: 2.54, summary: `2 × Tee ${tag} (M)` })
    expect(await leftM()).toBe(1)
    expect(sentTo()).toHaveLength(1)
    expect(sentTo()[0].text).toContain(`Night ${tag}`)
  })

  it('refuses more than are left, sold-out sizes and items not for sale', async () => {
    const { d } = deps()
    expect(await startMerchCheckout(d, input([line('M', 4)]))).toMatchObject({ ok: false, field: 'cart', error: expect.stringContaining('Only 3 left') })
    expect(await startMerchCheckout(d, input([line('S', 1)]))).toMatchObject({ ok: false, error: expect.stringContaining('sold out') })
    expect(await startMerchCheckout(d, input([line('XL', 1)]))).toMatchObject({ ok: false, field: 'cart' })
    expect(await startMerchCheckout(d, input([]))).toMatchObject({ ok: false, error: 'Your cart is empty.' })
    await payload.update({ collection: 'merch', id: tee.id, data: { available: false } })
    expect(await startMerchCheckout(d, input([line('M', 1)]))).toMatchObject({ ok: false, error: expect.stringContaining('no longer for sale') })
  })

  it('charges the price in the admin, whatever the browser sends', async () => {
    const { d } = deps()
    const res = await startMerchCheckout(d, input([{ ...line('M', 1), price: 1, unitPrice: 1 }]))
    expect(res).toMatchObject({ ok: true, total: 4000 })
  })

  it('never sells the last one twice when people race for it', async () => {
    const { d } = deps()
    const tries = await Promise.all(Array.from({ length: 5 }, () => startMerchCheckout(d, input([line('M', 2)]))))
    const won = tries.filter((t) => t.ok).length
    expect(won).toBeLessThanOrEqual(1)
    // Those turned away leave nothing held, so what's left can still be bought.
    expect(await leftM()).toBe(3 - won * 2)
    expect(await startMerchCheckout(d, input([line('M', 3 - won * 2)]))).toMatchObject({ ok: true })
  })

  it('checks the buyer and the pickup event', async () => {
    const { d } = deps()
    const cart = [line('M', 1)]
    expect(await startMerchCheckout(d, input(cart, { name: ' ' }))).toMatchObject({ field: 'name' })
    expect(await startMerchCheckout(d, input(cart, { email: 'nope' }))).toMatchObject({ field: 'email' })
    expect(await startMerchCheckout(d, input(cart, { acceptPolicy: false }))).toMatchObject({ field: 'acceptPolicy' })
    expect(await startMerchCheckout(d, input(cart, { pickupEventId: '' }))).toMatchObject({ field: 'pickupEventId' })
    const draft = await payload.create({ collection: 'events', draft: true, data: { title: `Secret ${tag}`, date: event.date, category: 'events', _status: 'draft' } })
    expect(await startMerchCheckout(d, input(cart, { pickupEventId: draft.id }))).toMatchObject({ field: 'pickupEventId' })
    expect(await startMerchCheckout(deps({ mode: 'off' }).d, input(cart))).toMatchObject({ ok: false, error: 'The shop is not open yet.' })
  })

  it('delivers only when that is switched on, in Whistler, and adds the price', async () => {
    const { d, square } = deps()
    const address = { line1: '1 Village Stroll', postalCode: 'v8e0a1' }
    const ship = () => startMerchCheckout(d, input([line('M', 1)], { delivery: 'ship', pickupEventId: '', address }))
    expect(await ship()).toMatchObject({ ok: false, error: expect.stringContaining("don't deliver") })
    await payload.updateGlobal({ slug: 'merch-settings', data: { shippingEnabled: true, shippingPrice: 15 } })
    expect(await startMerchCheckout(d, input([line('M', 1)], { delivery: 'ship', address: { ...address, postalCode: 'V6B 1A1' } }))).toMatchObject({ field: 'postalCode' })
    const res = await ship()
    expect(res).toMatchObject({ ok: true, total: 5500 })
    expect(square.createOrder.mock.calls[0][0].lines[1]).toEqual({ name: 'Delivery', quantity: 1, unitPrice: 1500 })
    if (!res.ok) throw new Error(res.error)
    expect(await orderOf(res.token)).toMatchObject({ delivery: 'ship', shipping: 15, address: { postalCode: 'V8E 0A1' } })
  })

  it('limits unpaid checkouts per email and per address', async () => {
    const { d } = deps()
    const email = `${tag}-same@example.com`
    await hold(d, 1, { email })
    expect(await startMerchCheckout(d, input([line('M', 1)], { email }))).toMatchObject({ ok: false, error: expect.stringContaining('waiting for payment') })
    // One address may hold three, whatever emails it uses.
    await payload.update({ collection: 'merch', id: tee.id, data: { stock: [{ size: 'M', quantity: 20 }] } })
    for (let i = 0; i < 3; i++) await hold(d, 1, { ip: '1.2.3.4' })
    expect(await startMerchCheckout(d, input([line('M', 1)], { ip: '1.2.3.4' }))).toMatchObject({ ok: false, error: expect.stringContaining('waiting for payment') })
    expect(await startMerchCheckout(d, input([line('M', 1)], { ip: '5.6.7.8' }))).toMatchObject({ ok: true })
  })

  it('keeps the hold after a decline, and gives stock back when it runs out or is cancelled', async () => {
    const { d, square } = deps()
    const a = await hold(d)
    square.createPayment.mockRejectedValueOnce(new SquareError('declined', 402, [{ code: 'GENERIC_DECLINE' }]))
    expect(await payMerchOrder(d, { token: a.token, sourceId: 'cnon:bad' })).toEqual({ ok: false, error: 'Your card was declined. Please try another card.' })
    expect(await leftM()).toBe(2)
    expect(await payMerchOrder({ ...d, now: later(11) }, { token: a.token, sourceId: 'cnon:ok' })).toMatchObject({ ok: false, startAgain: true })
    expect((await orderOf(a.token)).status).toBe('expired')
    expect(await leftM()).toBe(3)
    const b = await hold(d)
    await releaseMerchOrder(payload, (await orderOf(b.token)).id)
    expect(await leftM()).toBe(3)
    expect(await payMerchOrder(d, { token: 'nope', sourceId: 'x' })).toMatchObject({ ok: false, startAgain: true })
  })

  it('gives stock back when Square cannot be reached', async () => {
    const { d, square } = deps()
    square.createOrder.mockRejectedValueOnce(new Error('down'))
    expect(await startMerchCheckout(d, input([line('M', 2)]))).toMatchObject({ ok: false, error: expect.stringContaining('payment system') })
    expect(await leftM()).toBe(3)
  })

  it('honours a late payment while stock lasts, and refunds it when it has gone', async () => {
    const { d, square } = deps()
    const a = await hold(d, 2)
    const orderA = await orderOf(a.token)
    await releaseMerchOrder(payload, orderA.id)
    await completeMerchOrder(d, orderA.id, { paymentId: 'P-LATE' })
    expect((await orderOf(a.token)).status).toBe('paid')

    const b = await hold(d, 1)
    const orderB = await orderOf(b.token)
    await releaseMerchOrder(payload, orderB.id)
    const c = await hold(d, 1)
    await payMerchOrder(d, { token: c.token, sourceId: 'cnon:ok' })
    vi.mocked(payload.sendEmail).mockClear()
    await completeMerchOrder(d, orderB.id, { paymentId: 'P-TOO-LATE' })
    expect(square.refundPayment).toHaveBeenCalledWith(expect.objectContaining({ paymentId: 'P-TOO-LATE', amount: 4000 }))
    expect(await orderOf(b.token)).toMatchObject({ status: 'refunded', refundedAmount: 40 })
    expect(sentTo()[0].subject).toContain('sold out')
    expect(await leftM()).toBe(0)
  })

  it('never oversells when late payments race for the last one', async () => {
    const { d, square } = deps()
    const late: string[] = []
    for (let i = 0; i < 2; i++) {
      const o = await hold(d, 2)
      await releaseMerchOrder(payload, (await orderOf(o.token)).id)
      late.push(o.token)
    }
    const ids = await Promise.all(late.map(async (t) => (await orderOf(t)).id))
    await Promise.all(ids.map((id) => completeMerchOrder(d, id, { paymentId: `P-${id}` })))
    const paid = (await Promise.all(late.map(orderOf))).filter((o) => o.status === 'paid')
    // 3 in stock and 2 in each order, so one at most.
    expect(paid.length).toBeLessThanOrEqual(1)
    expect(square.refundPayment).toHaveBeenCalledTimes(2 - paid.length)
    expect(vi.mocked(payload.sendEmail)).toHaveBeenCalledTimes(2)
  })

  it('finishes an order from the order page when the webhook is late', async () => {
    const { d, square } = deps()
    const a = await hold(d)
    square.getOrder.mockResolvedValue({ id: 'x', tenders: [{ payment_id: 'P1' }] })
    square.getPayment.mockResolvedValue({ id: 'P1', status: 'COMPLETED', order_id: `SQ-${a.orderNumber}`, amount_money: { amount: 4000, currency: 'CAD' } })
    await syncMerchOrder(d, await orderOf(a.token))
    expect((await orderOf(a.token)).status).toBe('paid')
  })

  describe('Square webhooks', () => {
    const notificationUrl = `${siteUrl}/api/square/webhook`
    const send = (d: TicketingDeps, body: object) => {
      const raw = JSON.stringify(body)
      const signature = createHmac('sha256', 'k').update(notificationUrl + raw).digest('base64')
      return handleSquareWebhook(d, { body: raw, signature, signatureKey: 'k', notificationUrl })
    }
    const paid = (orderId: string, amount: number) => ({
      type: 'payment.updated',
      data: { object: { payment: { id: `P-${orderId}`, status: 'COMPLETED', order_id: orderId, amount_money: { amount, currency: 'CAD' } } } },
    })
    const refunded = (id: string, payment: string, amount: number) => ({
      type: 'refund.updated',
      data: { object: { refund: { id, status: 'COMPLETED', payment_id: payment, amount_money: { amount, currency: 'CAD' } } } },
    })

    it('completes the order once, however many arrive', async () => {
      const { d } = deps()
      const a = await hold(d)
      const event = paid(`SQ-${a.orderNumber}`, 4000)
      const both = await Promise.all([send(d, event), send(d, event)])
      expect(both.map((r) => r.reason)).toEqual(['completed', 'completed'])
      expect((await orderOf(a.token)).status).toBe('paid')
      expect(sentTo()).toHaveLength(1)
    })

    it('does not accept too small a payment, and still passes other payments on', async () => {
      const { d } = deps()
      const a = await hold(d)
      expect((await send(d, paid(`SQ-${a.orderNumber}`, 100))).reason).toBe('amount mismatch')
      expect((await orderOf(a.token)).status).toBe('pending')
      expect((await send(d, paid('SOMETHING-ELSE', 100))).reason).toBe('unknown order')
    })

    it('counts refunds made in Square once, and a full one puts the stock back', async () => {
      const { d } = deps()
      const a = await hold(d, 2)
      await payMerchOrder(d, { token: a.token, sourceId: 'cnon:ok' })
      const payment = `PAY-${a.orderNumber}`
      expect((await send(d, refunded('RF1', payment, 3000))).reason).toBe('partly refunded')
      expect((await send(d, refunded('RF1', payment, 3000))).reason).toBe('refund already counted')
      expect(await orderOf(a.token)).toMatchObject({ status: 'paid', refundedAmount: 30 })
      expect(await leftM()).toBe(1)
      expect((await send(d, refunded('RF2', payment, 5000))).reason).toBe('refunded')
      expect(await orderOf(a.token)).toMatchObject({ status: 'refunded', refundedAmount: 80 })
      expect(await leftM()).toBe(3)
    })
  })

  it('refunds from the admin, puts the stock back, and shows both in the accounts', async () => {
    const { d, square } = deps()
    const before = (await accountingReport(payload, {})).totals
    const a = await hold(d, 2)
    await payMerchOrder(d, { token: a.token, sourceId: 'cnon:ok' })
    const { id } = await orderOf(a.token)
    const sold = (await accountingReport(payload, {})).totals
    expect(sold.merchSales - before.merchSales).toBe(8000)
    expect(sold.squareFees - before.squareFees).toBe(254)

    expect(await refundMerchOrder(d, id, 'Wrong size')).toEqual({ ok: true })
    expect(square.refundPayment).toHaveBeenCalledWith(expect.objectContaining({ paymentId: `PAY-${a.orderNumber}`, amount: 8000, reason: 'Wrong size' }))
    expect(await refundMerchOrder(d, id, 'again')).toMatchObject({ ok: false })
    expect(await leftM()).toBe(3)
    expect((await accountingReport(payload, {})).totals.refunds - before.refunds).toBe(8000)
  })

  it('only hands over paid orders', async () => {
    const { d } = deps()
    const a = await hold(d)
    const { id } = await orderOf(a.token)
    expect(await setHandover(payload, id, true)).toMatchObject({ ok: false })
    await payMerchOrder(d, { token: a.token, sourceId: 'cnon:ok' })
    expect(await setHandover(payload, id, true)).toEqual({ ok: true })
    expect((await orderOf(a.token)).handover).toBe('done')
  })

  it('swaps a size on a paid order while the new one is in stock', async () => {
    const { d } = deps()
    await payload.update({ collection: 'merch', id: tee.id, data: { stock: [{ size: 'S', quantity: 0 }, { size: 'M', quantity: 3 }, { size: 'L', quantity: 2 }] } })
    const a = await hold(d, 2)
    const { id, items } = await orderOf(a.token)
    const item = items![0].id!
    expect(await swapSize(payload, id, item, 'L')).toMatchObject({ ok: false, error: 'Only paid orders can be changed.' })
    await payMerchOrder(d, { token: a.token, sourceId: 'cnon:ok' })
    expect(await swapSize(payload, id, item, 'S')).toMatchObject({ ok: false, error: expect.stringContaining('Not enough') })
    expect((await orderOf(a.token)).items![0].size).toBe('M')
    expect(await swapSize(payload, id, item, 'XXL')).toMatchObject({ ok: false, error: expect.stringContaining('no size XXL') })
    expect(await swapSize(payload, id, 'nope', 'L')).toMatchObject({ ok: false })

    expect(await swapSize(payload, id, item, 'L')).toEqual({ ok: true })
    expect(await orderOf(a.token)).toMatchObject({ summary: `2 × Tee ${tag} (L)`, items: [{ size: 'L' }], notes: expect.stringContaining('from M to L') })
    expect((await shopProducts(payload, [await payload.findByID({ collection: 'merch', id: tee.id })]))[0].sizes).toEqual([
      { size: 'S', left: 0 },
      { size: 'M', left: 3 },
      { size: 'L', left: 0 },
    ])
  })

  const api = async (path: string, token?: string, method = 'GET', body?: object) =>
    handleEndpoints({
      config,
      request: new Request(`http://localhost:3000/api${path}`, {
        method,
        body: body && JSON.stringify(body),
        headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { Authorization: `JWT ${token}` } : {}) },
      }),
    })
  async function loginAs(role: 'admin' | 'door') {
    const login = { email: `${role}-${tag}@example.com`, password: 'a-long-pass-1' }
    await payload.create({ collection: 'users', data: { ...login, role } })
    return (await payload.login({ collection: 'users', data: login })).token!
  }

  it('sells nothing while the feature is off, but keeps stock and finishes what was started', async () => {
    const { d } = deps()
    const admin = await loginAs('admin')
    const held = await hold(d)
    await payload.updateGlobal({ slug: 'feature-flags', data: { enabled: [] } })
    expect(await startMerchCheckout(d, input([line('M', 1)]))).toMatchObject({ ok: false, error: 'The shop is not open yet.' })
    expect(await payMerchOrder(d, { token: held.token, sourceId: 'cnon:ok' })).toMatchObject({ ok: true })
    expect((await orderOf(held.token)).status).toBe('paid')

    expect((await api('/merch-orders', admin)).status).toBe(403)
    expect((await api('/globals/merch-settings', admin)).status).toBe(403)
    expect((await api('/merch-orders-admin/1/refund', admin, 'POST')).status).toBe(403)
    // Editing an item while the stock field is hidden must not wipe its stock.
    expect((await api(`/merch/${tee.id}`, admin, 'PATCH', { description: 'New words' })).status).toBe(200)
    const after = await payload.findByID({ collection: 'merch', id: tee.id })
    expect(after).toMatchObject({ description: 'New words', stock: [{ size: 'S', quantity: 0 }, { size: 'M', quantity: 3 }] })
  })

  it('keeps orders and stock numbers private, and order buttons for admins', async () => {
    const tokens = { admin: await loginAs('admin'), door: await loginAs('door') }
    expect((await api('/merch-orders')).status).toBe(403)
    expect((await api('/merch-orders', tokens.door)).status).toBe(403)
    expect((await api('/merch-orders', tokens.admin)).status).toBe(200)
    expect((await api('/globals/merch-settings')).status).toBe(403)
    const stock = async (token?: string) => ((await (await api(`/merch/${tee.id}`, token)).json()) as Merch).stock ?? []
    expect(await stock()).toHaveLength(0)
    expect(await stock(tokens.door)).toHaveLength(0)
    expect(await stock(tokens.admin)).toHaveLength(2)
    for (const action of ['refund', 'resend', 'handover', 'size']) {
      expect((await api(`/merch-orders-admin/1/${action}`, undefined, 'POST')).status).toBe(401)
      expect((await api(`/merch-orders-admin/1/${action}`, tokens.door, 'POST')).status).toBe(403)
    }
  })
})
