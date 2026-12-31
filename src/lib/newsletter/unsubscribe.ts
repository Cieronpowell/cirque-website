import type { Payload } from 'payload'

import type { Subscriber } from '@/payload-types'
import { createRateLimiter } from '../rateLimit'
import { readSignedId, sameSignature, signLink } from '../signedLink'
import { siteUrl } from '../ticketing/env'

/** Whether they're off the list, and how their last press went. */
export type UnsubscribeState = { off: boolean; changed?: boolean; error?: string }

/** The email is part of the signature because SQLite can give a deleted signup's id to someone new. */
const sign = ({ id, email }: Pick<Subscriber, 'id' | 'email'>) => signLink(`cirque-unsubscribe:${id}:${email}`)

export const unsubscribeToken = async (person: Pick<Subscriber, 'id' | 'email'>) => `${person.id}-${await sign(person)}`

export const unsubscribeUrl = async (person: Pick<Subscriber, 'id' | 'email'>) =>
  `${siteUrl()}/unsubscribe/${await unsubscribeToken(person)}`

/** The signup an unsubscribe link belongs to, or null for a link that isn't one of ours. */
export async function findByUnsubscribeToken(payload: Pick<Payload, 'find'>, token: unknown): Promise<Subscriber | null> {
  const link = readSignedId(token)
  if (!link) return null
  const { docs } = await payload.find({
    collection: 'subscribers',
    where: { id: { equals: link.id } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  if (!docs[0]) return null
  return sameSignature(await sign(docs[0]), link.signature) ? docs[0] : null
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
