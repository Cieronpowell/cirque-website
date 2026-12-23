'use server'

import { headers } from 'next/headers'
import { getPayload } from 'payload'

import config from '@/payload.config'
import { setOnList, type UnsubscribeState } from './newsletter/unsubscribe'
import { clientIp, createRateLimiter } from './rateLimit'
import { addSubscriber, type SubscribeState } from './subscribe'

// 5 signups per IP per 10 minutes.
const allow = createRateLimiter({ limit: 5, windowMs: 10 * 60_000 })
// Looser: the link is already hard to guess, and people on one network may all be leaving.
const allowUnsubscribe = createRateLimiter({ limit: 30, windowMs: 10 * 60_000 })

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

/** The buttons on the page behind an unsubscribe link: leave the mailing list, or come back to it. */
export async function unsubscribeAction(prev: UnsubscribeState, formData: FormData): Promise<UnsubscribeState> {
  const off = formData.get('list') !== 'join'
  const failed = (error: string): UnsubscribeState => ({ off: Boolean(prev?.off), error })
  if (!allowUnsubscribe(clientIp(await headers()))) return failed('Too many tries. Please wait a few minutes and try again.')
  try {
    const ok = await setOnList(await getPayload({ config }), formData.get('token'), !off)
    return ok ? { off, changed: true } : failed("This link doesn't work any more.")
  } catch (err) {
    console.error('Unsubscribe failed', err)
    return failed('Something went wrong. Please try again.')
  }
}
