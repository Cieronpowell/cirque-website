'use server'

import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { getPayload } from 'payload'

import config from '@/payload.config'
import { clientIp, createRateLimiter } from '../rateLimit'
import { joinCrew, startCrew } from './service'

export type CrewState = { error?: string }

const allow = createRateLimiter({ limit: 20, windowMs: 10 * 60_000 })

/** The crew form on the tickets page: starts one, or joins the one behind a pasted link. */
export async function crewAction(_prev: CrewState, form: FormData): Promise<CrewState> {
  if (!allow(clientIp(await headers()))) return { error: 'Too many tries. Please wait a few minutes and try again.' }
  const token = form.get('token')
  const memberName = form.get('memberName')
  try {
    const payload = await getPayload({ config })
    const res =
      form.get('how') === 'join'
        ? await joinCrew(payload, token, { link: form.get('link'), memberName })
        : await startCrew(payload, token, { name: form.get('name'), memberName })
    if (!res.ok) return { error: res.error }
  } catch (err) {
    console.error('Crew form failed', err)
    return { error: 'Something went wrong. Please try again.' }
  }
  revalidatePath('/tickets/order/[token]', 'page')
  return {}
}
