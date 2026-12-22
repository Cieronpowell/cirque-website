'use server'

import { headers } from 'next/headers'
import { getPayload } from 'payload'

import config from '@/payload.config'
import { clientIp, createRateLimiter } from '../rateLimit'
import type { PayState } from '../ticketing/actions'
import { ticketingDeps } from '../ticketing/deps'
import { findMerchOrderByToken, payMerchOrder, releaseMerchOrder, startMerchCheckout } from './service'

export type BuyMerchState =
  | { status: 'idle' }
  | { status: 'error'; message: string; field?: string }
  /** Stock is held; the card form takes over. total is in cents. */
  | { status: 'pay'; token: string; orderNumber: string; total: number; expiresAt: string }

const TOO_MANY = 'Too many tries. Please wait a few minutes and try again.'
const allow = createRateLimiter({ limit: 10, windowMs: 10 * 60_000 })

export async function buyMerchAction(_prev: BuyMerchState, form: FormData): Promise<BuyMerchState> {
  if (form.get('company')) return { status: 'error', message: 'Something went wrong. Please try again.' }
  const ip = clientIp(await headers())
  if (!allow(ip)) return { status: 'error', message: TOO_MANY }
  try {
    const payload = await getPayload({ config })
    const res = await startMerchCheckout(ticketingDeps(payload), {
      cart: form.get('cart'),
      name: form.get('name'),
      email: form.get('email'),
      delivery: form.get('delivery'),
      pickupEventId: form.get('pickupEventId'),
      address: {
        line1: form.get('line1'),
        line2: form.get('line2'),
        city: form.get('city'),
        province: form.get('province'),
        postalCode: form.get('postalCode'),
      },
      acceptPolicy: form.get('acceptPolicy') === 'on',
      ip: ip === 'unknown' ? null : ip,
    })
    if (!res.ok) return { status: 'error', message: res.error, field: res.field }
    return { status: 'pay', token: res.token, orderNumber: res.orderNumber, total: res.total, expiresAt: res.expiresAt }
  } catch (err) {
    console.error('Merch checkout failed', err)
    return { status: 'error', message: 'Something went wrong. Please try again.' }
  }
}

export async function payMerchAction(token: string, sourceId: string): Promise<PayState> {
  if (!allow(clientIp(await headers()))) return { status: 'error', message: TOO_MANY }
  try {
    const payload = await getPayload({ config })
    const res = await payMerchOrder(ticketingDeps(payload), { token: String(token ?? ''), sourceId: String(sourceId ?? '') })
    return res.ok ? { status: 'paid', redirectUrl: res.redirectUrl } : { status: 'error', message: res.error, startAgain: res.startAgain }
  } catch (err) {
    console.error('Merch payment failed', err)
    return { status: 'error', message: 'Something went wrong. Your card was not charged. Please try again.' }
  }
}

/** The buyer went back to change their order: give the held stock back straight away. */
export async function cancelMerchCheckoutAction(token: string): Promise<void> {
  const payload = await getPayload({ config })
  const order = await findMerchOrderByToken(payload, String(token ?? ''))
  if (order?.status === 'pending') await releaseMerchOrder(payload, order.id)
}
