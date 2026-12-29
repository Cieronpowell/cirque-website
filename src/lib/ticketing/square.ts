/**
 * A small Square REST client. Plain fetch, so it runs on Node and on Cloudflare Workers.
 * Docs: https://developer.squareup.com/reference/square
 */
export const SQUARE_VERSION = '2026-11-18'

export type SquareConfig = {
  accessToken: string
  locationId: string
  environment: 'production' | 'sandbox'
  /** The e2e tests' stand-in, instead of Square. */
  url?: string
  fetch?: typeof fetch
}

export type Money = { amount: number; currency: 'CAD' }

export type CheckoutInput = {
  orderNumber: string
  idempotencyKey: string
  lines: Array<{ name: string; quantity: number; unitPrice: number }>
  discount?: { name: string; amount: number } | null
  bookingFee?: { perTicket: number; tickets: number } | null
  gstRate?: number | null
  buyerEmail: string
  /** Only for a Square-hosted checkout page. */
  redirectUrl?: string
}

export type PaymentLinkResult = {
  paymentLinkId: string
  url: string
  squareOrderId: string
  /** What Square will charge, in cents. Square does the tax rounding, so this is the truth. */
  total: number
  tax: number
}

export type SquareOrderResult = {
  squareOrderId: string
  /** What Square will charge, in cents. Square does the tax rounding, so this is the truth. */
  total: number
  tax: number
}

export type CardPaymentInput = {
  /** The one-time card token from Square's card form on our page. */
  sourceId: string
  idempotencyKey: string
  /** cents */
  amount: number
  squareOrderId: string
  orderNumber: string
  buyerEmail: string
}

export type SquarePayment = {
  id: string
  location_id?: string
  status: 'APPROVED' | 'PENDING' | 'COMPLETED' | 'CANCELED' | 'FAILED'
  order_id?: string
  amount_money?: Money
  total_money?: Money
  processing_fee?: Array<{ amount_money?: Money }>
  receipt_url?: string
}

export type SquareRefund = {
  id: string
  status: 'PENDING' | 'COMPLETED' | 'REJECTED' | 'FAILED'
  payment_id?: string
  amount_money?: Money
}

export class SquareError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly details?: unknown,
  ) {
    super(message)
    this.name = 'SquareError'
  }
}

const baseUrl = (env: SquareConfig['environment']) =>
  env === 'production' ? 'https://connect.squareup.com' : 'https://connect.squareupsandbox.com'

const cad = (amount: number): Money => ({ amount, currency: 'CAD' })

/**
 * Splits an order-level discount across ticket lines in proportion to their value, so the parts
 * add up exactly to the discount. Square applies a line-item discount to each line that
 * references it, so one shared discount would be counted once per line.
 */
export function splitDiscount(lineTotals: number[], discount: number): number[] {
  const total = lineTotals.reduce((a, b) => a + b, 0)
  if (discount <= 0 || total <= 0) return lineTotals.map(() => 0)
  const capped = Math.min(discount, total)
  const parts = lineTotals.map((t) => Math.floor((capped * t) / total))
  let left = capped - parts.reduce((a, b) => a + b, 0)
  // Hand out the rounding cents to the largest lines first, never past a line's own total.
  const order = lineTotals.map((t, i) => i).sort((a, b) => lineTotals[b] - lineTotals[a])
  for (let k = 0; left > 0; k = (k + 1) % order.length) {
    const i = order[k]
    if (parts[i] < lineTotals[i]) {
      parts[i] += 1
      left -= 1
    }
  }
  return parts
}

/** The Square order for a checkout: tickets, promo, booking fee and GST. Exported for tests. */
export function orderBody(input: CheckoutInput, locationId: string) {
  const lines = input.lines.filter((l) => l.quantity > 0)
  const shares = splitDiscount(
    lines.map((l) => l.unitPrice * l.quantity),
    input.discount?.amount ?? 0,
  )
  const discounts = input.discount
    ? shares.flatMap((amount, i) =>
        amount > 0
          ? [{ uid: `promo-${i}`, name: input.discount!.name, type: 'FIXED_AMOUNT', amount_money: cad(amount), scope: 'LINE_ITEM' }]
          : [],
      )
    : []
  const line_items: Array<Record<string, unknown>> = lines.map((l, i) => ({
    name: l.name,
    quantity: String(l.quantity),
    base_price_money: cad(l.unitPrice),
    applied_discounts: shares[i] > 0 ? [{ discount_uid: `promo-${i}` }] : undefined,
    applied_taxes: input.gstRate ? [{ tax_uid: 'gst' }] : undefined,
  }))
  if (input.bookingFee && input.bookingFee.perTicket > 0 && input.bookingFee.tickets > 0) {
    line_items.push({
      name: 'Booking fee',
      quantity: String(input.bookingFee.tickets),
      base_price_money: cad(input.bookingFee.perTicket),
      applied_taxes: input.gstRate ? [{ tax_uid: 'gst' }] : undefined,
    })
  }
  return {
    location_id: locationId,
    reference_id: input.orderNumber,
    line_items,
    discounts: discounts.length ? discounts : undefined,
    taxes: input.gstRate
      ? [{ uid: 'gst', name: 'GST', percentage: String(input.gstRate), scope: 'LINE_ITEM', type: 'ADDITIVE' }]
      : undefined,
  }
}

/** The request body for a Square-hosted checkout page. Exported for tests. */
export function paymentLinkBody(input: CheckoutInput, locationId: string) {
  return {
    idempotency_key: input.idempotencyKey,
    order: orderBody(input, locationId),
    checkout_options: {
      redirect_url: input.redirectUrl,
      ask_for_shipping_address: false,
      allow_tipping: false,
      enable_coupon: false,
      enable_loyalty: false,
    },
    pre_populated_data: { buyer_email: input.buyerEmail },
    payment_note: `The Cirque order ${input.orderNumber}`,
  }
}

export function createSquareClient(config: SquareConfig) {
  const doFetch = config.fetch ?? fetch
  const root = config.url ?? baseUrl(config.environment)

  async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    const res = await doFetch(`${root}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${config.accessToken}`,
        'Square-Version': SQUARE_VERSION,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    })
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>
    if (!res.ok) {
      const errors = json.errors as Array<{ detail?: string; code?: string }> | undefined
      throw new SquareError(errors?.[0]?.detail || `Square ${method} ${path} failed`, res.status, errors)
    }
    return json as T
  }

  return {
    async createPaymentLink(input: CheckoutInput): Promise<PaymentLinkResult> {
      const json = await call<{
        payment_link: { id: string; url: string; order_id: string }
        related_resources?: { orders?: Array<{ total_money?: Money; total_tax_money?: Money }> }
      }>('POST', '/v2/online-checkout/payment-links', paymentLinkBody(input, config.locationId))
      const order = json.related_resources?.orders?.[0]
      return {
        paymentLinkId: json.payment_link.id,
        url: json.payment_link.url,
        squareOrderId: json.payment_link.order_id,
        total: order?.total_money?.amount ?? -1,
        tax: order?.total_tax_money?.amount ?? 0,
      }
    },

    /** Creates the Square order a card payment on our page is attached to. */
    async createOrder(input: CheckoutInput): Promise<SquareOrderResult> {
      const json = await call<{ order: { id: string; total_money?: Money; total_tax_money?: Money } }>('POST', '/v2/orders', {
        idempotency_key: input.idempotencyKey,
        order: orderBody(input, config.locationId),
      })
      return {
        squareOrderId: json.order.id,
        total: json.order.total_money?.amount ?? -1,
        tax: json.order.total_tax_money?.amount ?? 0,
      }
    },

    /** Charges a card token from Square's card form for a Square order. */
    async createPayment(input: CardPaymentInput): Promise<SquarePayment> {
      const json = await call<{ payment: SquarePayment }>('POST', '/v2/payments', {
        idempotency_key: input.idempotencyKey,
        source_id: input.sourceId,
        amount_money: cad(input.amount),
        order_id: input.squareOrderId,
        location_id: config.locationId,
        autocomplete: true,
        buyer_email_address: input.buyerEmail,
        reference_id: input.orderNumber,
        note: `The Cirque order ${input.orderNumber}`,
      })
      return json.payment
    },

    /** Used when a fan comes back from checkout before the webhook has arrived. */
    async getOrder(id: string): Promise<{ id: string; state?: string; tenders?: Array<{ payment_id?: string }> }> {
      const json = await call<{ order: { id: string; state?: string; tenders?: Array<{ payment_id?: string }> } }>(
        'GET',
        `/v2/orders/${encodeURIComponent(id)}`,
      )
      return json.order
    },

    async getPayment(id: string): Promise<SquarePayment> {
      const json = await call<{ payment: SquarePayment }>('GET', `/v2/payments/${encodeURIComponent(id)}`)
      return json.payment
    },

    async refundPayment(input: { paymentId: string; amount: number; idempotencyKey: string; reason: string }) {
      const json = await call<{ refund: SquareRefund }>('POST', '/v2/refunds', {
        idempotency_key: input.idempotencyKey,
        payment_id: input.paymentId,
        amount_money: cad(input.amount),
        reason: input.reason.slice(0, 192),
      })
      return json.refund
    },
  }
}

export type SquareClient = ReturnType<typeof createSquareClient>

/** Square's processing fee on a payment, in cents (0 until Square reports it). */
export function processingFeeOf(payment: SquarePayment): number {
  return (payment.processing_fee ?? []).reduce((n, f) => n + (f.amount_money?.amount ?? 0), 0)
}

/**
 * Checks Square's webhook signature: base64 HMAC-SHA256 of the notification URL followed by the
 * raw body, keyed with the subscription's signature key.
 */
export async function verifySquareSignature(opts: {
  signature: string | null
  signatureKey: string
  notificationUrl: string
  body: string
}): Promise<boolean> {
  if (!opts.signature || !opts.signatureKey) return false
  const enc = new TextEncoder()
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(opts.signatureKey),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const mac = await globalThis.crypto.subtle.sign('HMAC', key, enc.encode(opts.notificationUrl + opts.body))
  const expected = btoa(String.fromCharCode(...new Uint8Array(mac)))
  return timingSafeEqual(expected, opts.signature)
}

function timingSafeEqual(a: string, b: string) {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

/** True when a failed call was Square's fault or ours (down, bad keys, too many requests), not a declined card. */
export const isSquareFault = (err: unknown) =>
  !(err instanceof SquareError) || err.status >= 500 || [401, 403, 429].includes(err.status)

/** A fan-friendly message for a failed card payment, from Square's error codes. */
export function cardErrorMessage(err: unknown): string {
  const codes = err instanceof SquareError && Array.isArray(err.details)
    ? (err.details as Array<{ code?: string }>).map((e) => e.code ?? '')
    : []
  const has = (...c: string[]) => codes.some((code) => c.includes(code))
  if (has('CVV_FAILURE', 'INVALID_CVV')) return 'The security code (CVV) was not accepted. Please check it and try again.'
  if (has('ADDRESS_VERIFICATION_FAILURE', 'INVALID_POSTAL_CODE')) return 'The postal code does not match your card. Please check it and try again.'
  if (has('INVALID_EXPIRATION', 'INVALID_EXPIRATION_DATE', 'INVALID_EXPIRATION_YEAR', 'EXPIRATION_FAILURE', 'CARD_EXPIRED'))
    return 'The expiry date was not accepted. Please check it and try again.'
  if (has('INSUFFICIENT_FUNDS')) return 'The card was declined for insufficient funds. Please try another card.'
  if (has('CARD_DECLINED', 'GENERIC_DECLINE', 'CARD_NOT_SUPPORTED', 'TRANSACTION_LIMIT', 'VOICE_FAILURE', 'PAN_FAILURE', 'CARD_DECLINED_VERIFICATION_REQUIRED', 'CARD_DECLINED_CALL_ISSUER'))
    return 'Your card was declined. Please try another card.'
  return 'The payment did not go through. Please try again.'
}
