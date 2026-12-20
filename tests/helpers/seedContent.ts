import { getPayload } from 'payload'

import config from '../../src/payload.config.js'

export const E2E_TAG = 'e2e'
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString()

export const e2eEvents = [
  { title: 'E2E Club Night', slug: 'e2e-club-night', date: inDays(10), category: 'club-nights' as const, venue: 'The GLC' },
  { title: 'E2E Festival', slug: 'e2e-festival', date: inDays(20), category: 'festival' as const, venue: '' },
  { title: 'E2E Pop Up', slug: 'e2e-pop-up', date: inDays(30), category: 'events' as const, venue: 'Village Square' },
]

export const e2eDJs = [
  {
    name: 'E2E Tightrope',
    slug: 'e2e-tightrope',
    genres: ['House', 'Disco'],
    basedIn: 'Whistler, BC',
    resident: true,
    shortBio: 'Walks the line between disco and house.',
    links: { instagram: 'https://instagram.com/e2e-tightrope', soundcloud: 'https://soundcloud.com/e2e-tightrope' },
  },
  { name: 'E2E Zz Juggler', slug: 'e2e-zz-juggler', genres: ['Drum & Bass'], resident: false },
]

/** Creates two DJs, three upcoming published events (the first with a DJ on its lineup) and a hidden draft. */
export async function seedContent() {
  const payload = await getPayload({ config })
  await cleanupContent()
  const djIds: number[] = []
  for (const dj of e2eDJs) {
    djIds.push((await payload.create({ collection: 'djs', data: dj })).id)
  }
  for (const [i, e] of e2eEvents.entries()) {
    await payload.create({
      collection: 'events',
      data: {
        ...e,
        city: 'Whistler, BC',
        summary: `${E2E_TAG} summary`,
        ticketUrl: 'https://example.com/tickets',
        djs: i === 0 ? [djIds[0]] : [],
        lineup: [{ name: 'DJ Ringmaster' }],
        _status: 'published',
      },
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
  await payload.delete({ collection: 'djs', where: { slug: { like: 'e2e-' } } })
  await payload.delete({ collection: 'subscribers', where: { email: { like: 'e2e-' } } })
}

export async function findSubscriber(email: string) {
  const payload = await getPayload({ config })
  const res = await payload.find({ collection: 'subscribers', where: { email: { equals: email } } })
  return res.docs[0] ?? null
}
