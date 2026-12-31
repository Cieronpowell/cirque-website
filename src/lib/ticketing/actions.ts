'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { getPayload } from 'payload'

import config from '@/payload.config'
import { clientIp, createRateLimiter } from '../rateLimit'
import { ticketingDeps } from './deps'
import { findOrderByToken, payOrder, releaseOrder, startCheckout } from './service'

export type BuyState =
  | { status: 'idle' }
  | { status: 'error'; message: string; field?: string }
  /** Tickets are held; the card form takes over. total is in cents. */
  | { status: 'pay'; token: string; orderNumber: string; total: number; expiresAt: string }

// A quick per-instance brake on scripts. The real limit on holding tickets is in the database
// (startCheckout: one unpaid checkout per email, three per IP address).
const allow = createRateLimiter({ limit: 10, windowMs: 10 * 60_000 })

export async function buyTicketsAction(_prev: BuyState, formData: FormData): Promise<BuyState> {
  if (formData.get('company')) return { status: 'error', message: 'Something went wrong. Please try again.' }
  const ip = clientIp(await headers())
  if (!allow(ip)) {
    return { status: 'error', message: 'Too many tries. Please wait a few minutes and try again.' }
  }

  const quantities: Record<string, number> = {}
  for (const [key, value] of formData.entries()) {
    if (key.startsWith('qty-')) quantities[key.slice(4)] = Number(value)
  }

  let target: string
  try {
    const payload = await getPayload({ config })
    const res = await startCheckout(ticketingDeps(payload), {
      eventId: String(formData.get('eventId') ?? ''),
      quantities,
      name: formData.get('name'),
      email: formData.get('email'),
      promoCode: formData.get('promoCode'),
      acceptPolicy: formData.get('acceptPolicy') === 'on',
      crewCode: formData.get('crewCode'),
      crewName: formData.get('crewName'),
      ip: ip === 'unknown' ? null : ip,
    })
    if (!res.ok) return { status: 'error', message: res.error, field: res.field }
    if (res.next === 'pay') {
      return { status: 'pay', token: res.token, orderNumber: res.orderNumber, total: res.total, expiresAt: res.expiresAt }
    }
    target = res.redirectUrl
  } catch (err) {
    console.error('Checkout failed', err)
    return { status: 'error', message: 'Something went wrong. Please try again.' }
  }
  redirect(target)
}

export type PayState = { status: 'idle' } | { status: 'error'; message: string; startAgain?: boolean } | { status: 'paid'; redirectUrl: string }

/** Charges the card token from the card form on the event page. */
export async function payTicketsAction(token: string, sourceId: string): Promise<PayState> {
  const ip = clientIp(await headers())
  if (!allow(ip)) return { status: 'error', message: 'Too many tries. Please wait a few minutes and try again.' }
  try {
    const payload = await getPayload({ config })
    const res = await payOrder(ticketingDeps(payload), { token: String(token ?? ''), sourceId: String(sourceId ?? '') })
    return res.ok ? { status: 'paid', redirectUrl: res.redirectUrl } : { status: 'error', message: res.error, startAgain: res.startAgain }
  } catch (err) {
    console.error('Payment failed', err)
    return { status: 'error', message: 'Something went wrong. Your card was not charged. Please try again.' }
  }
}

/** The fan went back to change their tickets: give the held ones back straight away. */
export async function cancelCheckoutAction(token: string): Promise<void> {
  const payload = await getPayload({ config })
  const order = await findOrderByToken(payload, String(token ?? ''))
  if (order?.status === 'pending') await releaseOrder(payload, order.id)
}
