// @vitest-environment node
import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'

let payload: Payload
let adminToken = ''
let doorToken = ''
const tag = `sec-${Date.now()}`
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

/** A real REST request, through the same handler the site uses. */
const api = async (path: string, token?: string, init: RequestInit = {}) =>
  handleEndpoints({
    config,
    request: new Request(`http://localhost:3000/api${path}`, {
      ...init,
      headers: { ...(init.headers ?? {}), ...(token ? { Authorization: `JWT ${token}` } : {}) },
    }),
  })

const photo = (name: string) =>
  payload.create({
    collection: 'media',
    data: { alt: `${name} ${tag}` },
    file: { data: PNG, mimetype: 'image/png', name: `${tag}-${name}.png`, size: PNG.length },
  })

const event = (title: string, status: 'draft' | 'published', image?: number) =>
  payload.create({
    collection: 'events',
    data: { title: `${title} ${tag}`, date: new Date(Date.now() + 864e5).toISOString(), category: 'events', image, _status: status },
    draft: status === 'draft',
  })

async function cleanup() {
  await payload.delete({ collection: 'ledger-entries', where: { description: { contains: tag } } })
  await payload.delete({ collection: 'ticket-tiers', where: { name: { contains: tag } } })
  await payload.delete({ collection: 'events', where: { title: { contains: tag } } })
  await payload.delete({ collection: 'media', where: { alt: { contains: tag } } })
  await payload.delete({ collection: 'users', where: { email: { contains: tag } } })
}

describe('what the public and door staff can reach', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    for (const role of ['admin', 'door'] as const) {
      const login = { email: `${role}-${tag}@example.com`, password: 'a-long-pass-1' }
      await payload.create({ collection: 'users', data: { ...login, role } })
      const { token } = await payload.login({ collection: 'users', data: login })
      if (role === 'admin') adminToken = token!
      else doorToken = token!
    }
  })
  afterAll(cleanup)

  it('hides the ticket tiers of an event that has not been announced', async () => {
    const live = await event('Live', 'published')
    const secret = await event('Secret', 'draft')
    for (const [e, name] of [[live, 'Live'], [secret, 'Secret']] as const) {
      await payload.create({ collection: 'ticket-tiers', data: { event: e.id, name: `${name} ${tag}`, price: 20, capacity: 10 } })
    }
    const names = async (token?: string) => {
      const res = await api(`/ticket-tiers?limit=100&where[name][contains]=${tag}`, token)
      return ((await res.json()) as { docs: { name: string }[] }).docs.map((d) => d.name.split(' ')[0]).sort()
    }
    expect(await names()).toEqual(['Live'])
    expect(await names(doorToken)).toEqual(['Live'])
    expect(await names(adminToken)).toEqual(['Live', 'Secret'])

    // The site's own pages still see the tiers of a published event.
    const page = await payload.findByID({ collection: 'events', id: live.id, overrideAccess: false })
    expect(page.ticketTiers?.docs).toHaveLength(1)
  })

})
