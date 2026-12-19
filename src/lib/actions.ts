'use server'

import { getPayload } from 'payload'

import config from '@/payload.config'
import { addSubscriber, type SubscribeState } from './subscribe'

export async function subscribeAction(
  _prev: SubscribeState,
  formData: FormData,
): Promise<SubscribeState> {
  // Honeypot: real visitors never fill this hidden field.
  if (formData.get('company')) return { status: 'success', message: "You're in!" }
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
