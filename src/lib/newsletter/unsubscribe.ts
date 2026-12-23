import type { Payload } from 'payload'

import type { Subscriber } from '@/payload-types'
import { siteUrl } from '../ticketing/env'

export type UnsubscribeState = { status: 'idle' } | { status: 'done' } | { status: 'error'; message: string }

/**
 * Signs one person's unsubscribe link. It's worked out from PAYLOAD_SECRET rather than stored, so
 * changing that secret breaks the links in emails already sent. The email is part of it because
 * SQLite can give a deleted signup's id to someone new.
 */
async function sign({ id, email }: Pick<Subscriber, 'id' | 'email'>, secret = process.env.PAYLOAD_SECRET): Promise<string> {
  if (!secret) throw new Error('PAYLOAD_SECRET is not set')
  const text = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', text.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mac = await crypto.subtle.sign('HMAC', key, text.encode(`cirque-unsubscribe:${id}:${email}`))
  return Array.from(new Uint8Array(mac).slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('')
}

export const unsubscribeToken = async (person: Pick<Subscriber, 'id' | 'email'>) => `${person.id}-${await sign(person)}`

export const unsubscribeUrl = async (person: Pick<Subscriber, 'id' | 'email'>) =>
  `${siteUrl()}/unsubscribe/${await unsubscribeToken(person)}`

/** The signup an unsubscribe link belongs to, or null for a link that isn't one of ours. */
export async function findByUnsubscribeToken(payload: Pick<Payload, 'find'>, token: unknown): Promise<Subscriber | null> {
  const [, id, given] = (typeof token === 'string' && /^(\d{1,15})-([0-9a-f]{32})$/.exec(token)) || []
  if (!id || !given) return null
  const { docs } = await payload.find({
    collection: 'subscribers',
    where: { id: { equals: Number(id) } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  if (!docs[0]) return null
  const expected = await sign(docs[0])
  let diff = 0
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ given.charCodeAt(i)
  return diff === 0 ? docs[0] : null
}

/** Takes someone off the mailing list. True when they are off it, including when they already were. */
export async function unsubscribe(payload: Pick<Payload, 'find' | 'update'>, token: unknown): Promise<boolean> {
  const person = await findByUnsubscribeToken(payload, token)
  if (!person) return false
  if (!person.unsubscribedAt) {
    await payload.update({
      collection: 'subscribers',
      id: person.id,
      data: { unsubscribedAt: new Date().toISOString() },
      overrideAccess: true,
    })
  }
  return true
}
