'use server'

import { headers } from 'next/headers'
import { getPayload } from 'payload'

import config from '@/payload.config'
import { unsubscribe, type UnsubscribeState } from './newsletter/unsubscribe'
import { clientIp, createRateLimiter } from './rateLimit'
import { addSubscriber, type SubscribeState } from './subscribe'

// 5 signups per IP per 10 minutes.
const allow = createRateLimiter({ limit: 5, windowMs: 10 * 60_000 })

export async function subscribeAction(
  _prev: SubscribeState,
  formData: FormData,
): Promise<SubscribeState> {
  // Honeypot: real visitors never fill this hidden field.
  if (formData.get('company')) return { status: 'success', message: "You're in!" }
  if (!allow(clientIp(await headers()))) {
    return { status: 'error', message: 'Too many tries. Please wait a few minutes and try again.' }
  }
  try {
    const payload = await getPayload({ config })
    return await addSubscriber(payload, {
      email: formData.get('email'),
      name: formData.get('name'),
      source: formData.get('source'),
    })
  } catch (err) {
    console.error('Signup failed', err)
    return { status: 'error', message: 'Something went wrong. Please try again.' }
  }
}

export async function unsubscribeAction(_prev: UnsubscribeState, formData: FormData): Promise<UnsubscribeState> {
  try {
    const done = await unsubscribe(await getPayload({ config }), formData.get('token'))
    return done ? { status: 'done' } : { status: 'error', message: "This link doesn't work any more." }
  } catch (err) {
    console.error('Unsubscribe failed', err)
    return { status: 'error', message: 'Something went wrong. Please try again.' }
  }
}
