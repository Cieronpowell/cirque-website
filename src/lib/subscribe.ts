import type { Payload } from 'payload'

import { raiseAlert } from './alerts'
import { sendRejoinLink } from './newsletter/unsubscribe'

export type SubscribeState =
  | { status: 'idle' }
  | { status: 'success'; message: string }
  | { status: 'error'; message: string }

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const email = raw.trim().toLowerCase()
  if (email.length > 254 || !EMAIL_RE.test(email)) return null
  return email
}

type Source = 'homepage' | 'signup-page'

/** Adds an email to the Signups collection, or emails someone who had left it a link to come back. Repeat signups count as success. */
export async function addSubscriber(
  payload: Payload,
  input: { email: unknown; name?: unknown; source?: unknown },
): Promise<SubscribeState> {
  const email = normalizeEmail(input.email)
  if (!email) return { status: 'error', message: 'Please enter a valid email address.' }

  const source: Source = input.source === 'signup-page' ? 'signup-page' : 'homepage'
  const name = typeof input.name === 'string' ? input.name.trim().slice(0, 120) : undefined

  const existing = await payload.find({
    collection: 'subscribers',
    where: { email: { equals: email } },
    limit: 1,
    overrideAccess: true,
  })
  // Same answer whether or not the email was already there, so the form can't be used to
  // find out who has signed up.
  const [known] = existing.docs
  if (known) {
    if (known.unsubscribedAt) {
      try {
        await sendRejoinLink(payload, known)
      } catch (err) {
        // An error on screen would show that this person had unsubscribed. The team hears about it instead.
        payload.logger.error({ err, subscriber: known.id }, 'Could not send a rejoin link')
        await raiseAlert(payload, {
          kind: 'email',
          key: `newsletter-rejoin:${known.id}`,
          title: "Someone who wants back on the mailing list didn't get their link",
          detail: 'Check with them, then clear the Unsubscribed date on their signup.',
          err,
          link: `/admin/collections/subscribers/${known.id}`,
        })
      }
    }
    return SUBSCRIBED
  }

  try {
    await payload.create({
      collection: 'subscribers',
      data: { email, name: name || undefined, source },
      overrideAccess: true,
    })
  } catch (err) {
    // Two signups for the same email at once: the unique index rejects the second one.
    if (isDuplicateEmail(err)) return SUBSCRIBED
    throw err
  }
  return SUBSCRIBED
}

export const SUBSCRIBED: SubscribeState = {
  status: 'success',
  message: "You're in! Watch your inbox for lineups and promos.",
}

function isDuplicateEmail(err: unknown) {
  const e = err as { name?: string; data?: { errors?: Array<{ path?: string }> }; message?: string }
  return (
    (e?.name === 'ValidationError' && !!e.data?.errors?.some((x) => x.path === 'email')) ||
    /unique/i.test(e?.message ?? '')
  )
}
