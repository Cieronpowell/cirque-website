import type { Payload } from 'payload'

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

/** Adds an email to the Signups collection. Repeat signups count as success. */
export async function addSubscriber(
  payload: Pick<Payload, 'find' | 'create'>,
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
  if (existing.totalDocs > 0) {
    return { status: 'success', message: "You're already on the list. See you under the big top!" }
  }

  await payload.create({
    collection: 'subscribers',
    data: { email, name: name || undefined, source },
    overrideAccess: true,
  })
  return { status: 'success', message: "You're in! Watch your inbox for lineups and promos." }
}
