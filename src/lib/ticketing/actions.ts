'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { getPayload } from 'payload'

import config from '@/payload.config'
import { clientIp, createRateLimiter } from '../rateLimit'
import { ticketingDeps } from './deps'
import { completeOrder, findOrderByToken, startCheckout } from './service'

export type BuyState = { status: 'idle' } | { status: 'error'; message: string; field?: string }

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
      ip: ip === 'unknown' ? null : ip,
    })
    if (!res.ok) return { status: 'error', message: res.error, field: res.field }
    target = res.redirectUrl
  } catch (err) {
    console.error('Checkout failed', err)
    return { status: 'error', message: 'Something went wrong. Please try again.' }
  }
  redirect(target)
}

/** Pretend payment for local development and tests. Does nothing unless SQUARE_ENVIRONMENT=fake. */
export async function fakePayAction(formData: FormData) {
  const payload = await getPayload({ config })
  const deps = ticketingDeps(payload)
  if (deps.mode !== 'fake') throw new Error('Fake payments are off')
  const token = String(formData.get('token') ?? '')
  const order = await findOrderByToken(payload, token)
  if (!order) throw new Error('Order not found')
  await completeOrder(deps, order.id, { paymentId: `FAKE-${order.orderNumber}` })
  redirect(`/tickets/order/${token}`)
}
