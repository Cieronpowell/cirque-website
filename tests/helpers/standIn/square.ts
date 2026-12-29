import { createHmac, randomBytes } from 'node:crypto'

/**
 * A stand-in for the parts of Square the site uses, for tests that buy things. It answers the way
 * Square does: it adds up the order itself, takes one payment per order, won't repeat a request with
 * the same idempotency key, leaves the processing fee out until later, and reports payments and
 * refunds back to the site with signed webhooks.
 */

type Money = { amount: number; currency: string }
type LineItem = {
  name: string
  quantity: string
  base_price_money: Money
  applied_discounts?: Array<{ discount_uid: string }>
  applied_taxes?: Array<{ tax_uid: string }>
}
type OrderBody = {
  location_id: string
  reference_id?: string
  line_items: LineItem[]
  discounts?: Array<{ uid: string; amount_money: Money }>
  taxes?: Array<{ uid: string; percentage: string }>
}
export type StandInOrder = OrderBody & {
  id: string
  state: 'OPEN' | 'COMPLETED'
  total_money: Money
  total_tax_money: Money
  tenders?: Array<{ payment_id: string }>
}
export type StandInPayment = {
  id: string
  location_id: string
  status: 'COMPLETED'
  order_id: string
  reference_id?: string
  amount_money: Money
  processing_fee?: Array<{ amount_money: Money }>
}
export type StandInRefund = { id: string; status: 'PENDING' | 'COMPLETED'; payment_id: string; amount_money: Money; reason?: string }

export type StandInSettings = {
  accessToken: string
  locationId: string
  signatureKey: string
  /** Where webhooks go. The signature covers this address too. */
  notificationUrl: string
  /** How long after a payment or refund its webhook is sent. */
  webhookDelayMs?: number
}

/** Card tokens. The first two are Square's own sandbox ones; the browser adds a suffix, as each token is used once. */
export const CARD_OK = 'cnon:card-nonce-ok'
export const CARD_DECLINED = 'cnon:card-nonce-declined'
/** The card is charged, but the site never hears back: the connection drops on the way. */
export const CARD_REPLY_LOST = 'cnon:stand-in-reply-lost'
/** The same, and Square's messages about it are held up until the test calls release. */
export const CARD_LATE = 'cnon:stand-in-late'

const cad = (amount: number): Money => ({ amount, currency: 'CAD' })
const newId = (prefix: string) => `${prefix}_${randomBytes(8).toString('hex')}`
const error = (status: number, code: string, detail: string) => ({ status, body: { errors: [{ code, detail }] } })

/** What Square charges for an order, from the order as it was sent. */
export function orderTotals(order: Pick<OrderBody, 'line_items' | 'discounts' | 'taxes'>) {
  let beforeTax = 0
  let tax = 0
  for (const line of order.line_items) {
    // A line discount comes off every line that names it, so one shared by two lines counts twice.
    const off = (line.applied_discounts ?? []).reduce(
      (n, d) => n + (order.discounts?.find((o) => o.uid === d.discount_uid)?.amount_money.amount ?? 0),
      0,
    )
    const net = Math.max(0, line.base_price_money.amount * Number(line.quantity) - off)
    beforeTax += net
    for (const t of line.applied_taxes ?? []) tax += (net * Number(order.taxes?.find((o) => o.uid === t.tax_uid)?.percentage ?? 0)) / 100
  }
  const rounded = Math.round(Number(tax.toFixed(6)))
  return { total: beforeTax + rounded, tax: rounded }
}

export function createStandInSquare(settings: StandInSettings) {
  const orders = new Map<string, StandInOrder>()
  const payments = new Map<string, StandInPayment>()
  const refunds = new Map<string, StandInRefund>()
  const answered = new Map<string, { status: number; body: unknown }>()
  /** Every webhook sent, and what the site answered. */
  const webhooks: Array<{ type: string; id: string; status: number }> = []

  async function deliver(type: string, id: string, object: unknown) {
    const body = JSON.stringify({ merchant_id: 'stand-in', type, event_id: newId('evt'), data: { type: type.split('.')[0], id, object } })
    const signature = createHmac('sha256', settings.signatureKey).update(settings.notificationUrl + body).digest('base64')
    const status = await fetch(settings.notificationUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-square-hmacsha256-signature': signature },
      body,
    }).then(
      (res) => res.status,
      () => 0,
    )
    webhooks.push({ type, id, status })
  }

  /** Messages held up on the way, by the site's order number. */
  const heldUp = new Map<string, () => void>()

  /** Square tells the site twice about most things, so this does too. */
  function report(types: string[], id: string, object: () => unknown) {
    setTimeout(async () => {
      for (const type of types) await deliver(type, id, object())
    }, settings.webhookDelayMs ?? 300)
  }

  function release(orderNumber: string) {
    const send = heldUp.get(orderNumber)
    heldUp.delete(orderNumber)
    send?.()
    return Boolean(send)
  }

  function createOrder(order: OrderBody) {
    if (order.location_id !== settings.locationId) return error(404, 'NOT_FOUND', 'Location not found.')
    if (!order.line_items?.length) return error(400, 'MISSING_REQUIRED_PARAMETER', 'The order has no items.')
    if (order.line_items.some((l) => l.base_price_money.currency !== 'CAD' || !(Number(l.quantity) > 0)))
      return error(400, 'INVALID_VALUE', 'Bad price or quantity.')
    const { total, tax } = orderTotals(order)
    const made: StandInOrder = { ...order, id: newId('order'), state: 'OPEN', total_money: cad(total), total_tax_money: cad(tax) }
    orders.set(made.id, made)
    return { status: 200, body: { order: made } }
  }

  function createPayment(input: { source_id: string; amount_money: Money; order_id: string; location_id: string; reference_id?: string; autocomplete?: boolean }) {
    const order = orders.get(input.order_id)
    if (!order || input.location_id !== settings.locationId) return error(404, 'NOT_FOUND', 'Order not found.')
    if (order.state !== 'OPEN') return error(400, 'BAD_REQUEST', 'The order is already paid.')
    if (input.amount_money.currency !== 'CAD' || input.amount_money.amount !== order.total_money.amount)
      return error(400, 'BAD_REQUEST', 'The payment does not match the order total.')
    if (input.source_id.startsWith(CARD_DECLINED)) return error(402, 'GENERIC_DECLINE', "Authorization error: 'GENERIC_DECLINE'")
    const late = input.source_id.startsWith(CARD_LATE)
    const lost = late || input.source_id.startsWith(CARD_REPLY_LOST)
    if (!lost && !input.source_id.startsWith(CARD_OK)) return error(404, 'NOT_FOUND', 'Card nonce not found.')

    const payment: StandInPayment = {
      id: newId('pay'),
      location_id: settings.locationId,
      status: 'COMPLETED',
      order_id: order.id,
      reference_id: input.reference_id,
      amount_money: input.amount_money,
    }
    payments.set(payment.id, payment)
    order.state = 'COMPLETED'
    order.tenders = [{ payment_id: payment.id }]
    const answer = { ...payment }
    // 2.9% + 30 cents, known only once the payment settles.
    payment.processing_fee = [{ amount_money: cad(Math.round(payment.amount_money.amount * 0.029) + 30) }]
    const tell = () => report(['payment.created', 'payment.updated'], payment.id, () => ({ payment }))
    if (late) heldUp.set(order.reference_id ?? '', tell)
    else tell()
    return lost ? error(504, 'GATEWAY_TIMEOUT', 'The reply was lost.') : { status: 200, body: { payment: answer } }
  }

  function refundPayment(input: { payment_id: string; amount_money: Money; reason?: string }) {
    const payment = payments.get(input.payment_id)
    if (!payment) return error(404, 'NOT_FOUND', 'Payment not found.')
    const before = [...refunds.values()].filter((r) => r.payment_id === payment.id).reduce((n, r) => n + r.amount_money.amount, 0)
    if (!(input.amount_money.amount > 0) || before + input.amount_money.amount > payment.amount_money.amount)
      return error(400, 'REFUND_AMOUNT_INVALID', 'The requested refund amount exceeds the amount available to refund.')
    const refund: StandInRefund = { id: newId('refund'), status: 'PENDING', payment_id: payment.id, amount_money: input.amount_money, reason: input.reason }
    refunds.set(refund.id, refund)
    const answer = { ...refund }
    refund.status = 'COMPLETED'
    report(['refund.created', 'refund.updated'], refund.id, () => ({ refund }))
    return { status: 200, body: { refund: answer } }
  }

  /** One request from the site, answered as Square would. */
  function handle(req: { method: string; path: string; authorization?: string; body?: Record<string, unknown> }): { status: number; body: unknown } {
    if (req.authorization !== `Bearer ${settings.accessToken}`) return error(401, 'UNAUTHORIZED', 'This request could not be authorized.')
    const [, collection, id] = req.path.match(/^\/v2\/(orders|payments|refunds)(?:\/([^/]+))?$/) ?? []
    if (req.method === 'GET' && collection === 'payments' && !id) return { status: 200, body: { payments: [...payments.values()] } }
    if (req.method === 'GET' && id) {
      if (collection === 'orders' && orders.has(id)) return { status: 200, body: { order: orders.get(id) } }
      if (collection === 'payments' && payments.has(id)) return { status: 200, body: { payment: payments.get(id) } }
    }
    if (req.method === 'POST' && collection && !id) {
      const key = req.body?.idempotency_key as string | undefined
      if (!key) return error(400, 'MISSING_REQUIRED_PARAMETER', 'Missing idempotency_key.')
      const before = answered.get(`${collection}:${key}`)
      if (before) return before
      const input = req.body as never
      const answer =
        collection === 'orders' ? createOrder((req.body as { order: OrderBody }).order) : collection === 'payments' ? createPayment(input) : refundPayment(input)
      answered.set(`${collection}:${key}`, answer)
      return answer
    }
    return error(404, 'NOT_FOUND', 'Resource not found.')
  }

  /** Everything that happened to one of the site's orders, by its order number. */
  function history(orderNumber: string) {
    const mine = [...orders.values()].filter((o) => o.reference_id === orderNumber)
    const paid = [...payments.values()].filter((p) => mine.some((o) => o.id === p.order_id))
    const back = [...refunds.values()].filter((r) => paid.some((p) => p.id === r.payment_id))
    const ids = [...paid, ...back].map((x) => x.id)
    return { orders: mine, payments: paid, refunds: back, webhooks: webhooks.filter((w) => ids.includes(w.id)) }
  }

  return { handle, history, refundPayment, release }
}

export type StandInHistory = ReturnType<ReturnType<typeof createStandInSquare>['history']>
