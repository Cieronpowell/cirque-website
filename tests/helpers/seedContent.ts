import { getPayload } from 'payload'

import config from '../../src/payload.config.js'

export const E2E_TAG = 'e2e'
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString()

export const e2eEvents = [
  { title: 'E2E Club Night', slug: 'e2e-club-night', date: inDays(10), category: 'club-nights' as const, venue: 'The GLC' },
  { title: 'E2E Festival', slug: 'e2e-festival', date: inDays(20), category: 'festival' as const, venue: '' },
  { title: 'E2E Pop Up', slug: 'e2e-pop-up', date: inDays(30), category: 'events' as const, venue: 'Village Square' },
]

/** Creates three upcoming published events and a hidden draft for the site tests. */
export async function seedContent() {
  const payload = await getPayload({ config })
  await cleanupContent()
  for (const e of e2eEvents) {
    await payload.create({
      collection: 'events',
      data: { ...e, city: 'Whistler, BC', summary: `${E2E_TAG} summary`, ticketUrl: 'https://example.com/tickets', lineup: [{ name: 'DJ Ringmaster' }], _status: 'published' },
    })
  }
  await payload.create({
    collection: 'events',
    data: { title: 'E2E Secret Draft', slug: 'e2e-secret-draft', date: inDays(5), category: 'events', _status: 'draft' },
    draft: true,
  })
}

export async function cleanupContent() {
  const payload = await getPayload({ config })
  await payload.delete({ collection: 'events', where: { slug: { like: 'e2e-' } } })
  await payload.delete({ collection: 'subscribers', where: { email: { like: 'e2e-' } } })
}

export async function findSubscriber(email: string) {
  const payload = await getPayload({ config })
  const res = await payload.find({ collection: 'subscribers', where: { email: { equals: email } } })
  return res.docs[0] ?? null
}
