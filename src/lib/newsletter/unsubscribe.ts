import type { Payload } from 'payload'

import type { Subscriber } from '@/payload-types'
import { createRateLimiter } from '../rateLimit'
import { siteUrl } from '../ticketing/env'

/** Whether they're off the list, and how their last press went. */
export type UnsubscribeState = { off: boolean; changed?: boolean; error?: string }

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

/**
 * Takes the person a link belongs to off the mailing list, or puts them back on it. True when it
 * worked, including when there was nothing to change. False for a link that isn't one of ours.
 */
export async function setOnList(payload: Pick<Payload, 'find' | 'update'>, token: unknown, on: boolean): Promise<boolean> {
  const person = await findByUnsubscribeToken(payload, token)
  if (!person) return false
  if (Boolean(person.unsubscribedAt) === on) {
    await payload.update({
      collection: 'subscribers',
      id: person.id,
      data: { unsubscribedAt: on ? null : new Date().toISOString() },
      overrideAccess: true,
    })
  }
  return true
}

// One a day for each person, so nobody can fill someone's inbox by typing their email into the form.
const allowEmail = createRateLimiter({ limit: 1, windowMs: 24 * 60 * 60_000 })

/** Someone who unsubscribed was entered in the signup form. Anyone could have typed it, so ask the owner of the address. */
export async function sendRejoinLink(payload: Pick<Payload, 'sendEmail'>, person: Pick<Subscriber, 'id' | 'email'>): Promise<void> {
  if (!allowEmail(person.email)) return
  const link = await unsubscribeUrl(person)
  const ask = 'You unsubscribed from the Cirque mailing list before. To get lineups and promos again, open this page and press "Put me back on the list":'
  const ignore = "If this wasn't you, ignore this email and nothing will change."
  await payload.sendEmail({
    to: person.email,
    subject: 'Rejoin the Cirque mailing list?',
    text: [ask, link, ignore, 'The Cirque · Whistler, BC'].join('\n\n'),
    html: `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#2b1d14">
  <p>${ask}</p>
  <p><a href="${link}" style="color:#b3261e">Rejoin the mailing list</a></p>
  <p>${ignore}</p>
  <p style="font-size:12px;color:#6b4f3a">The Cirque · Whistler, BC</p>
</body></html>`,
  })
}
