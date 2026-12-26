// @vitest-environment node
import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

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
  await payload.delete({ collection: 'galleries', where: { title: { contains: tag } } })
  await payload.delete({ collection: 'pages', where: { title: { contains: tag } } })
  await payload.delete({ collection: 'venues', where: { name: { contains: tag } } })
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

  it('locks a receipt to admins as soon as it is on an income or expense entry', async () => {
    const receipt = await photo('receipt')
    const file = `/media/file/${receipt.filename}`
    await payload.create({
      collection: 'ledger-entries',
      data: { date: new Date().toISOString(), type: 'expense', category: 'other', description: `Hire ${tag}`, amount: 10, receipt: receipt.id },
    })
    expect((await payload.findByID({ collection: 'media', id: receipt.id })).private).toBe(true)
    expect((await api(file)).status).toBe(403)
    expect((await api(file, doorToken)).status).toBe(403)
    expect((await api(file, adminToken)).status).toBe(200)
  })

  it('keeps a receipt closed from the moment it is uploaded, before any entry is saved', async () => {
    // What the receipt box on an entry sends.
    const body = new FormData()
    body.append('file', new File([PNG], `${tag}-hire.png`, { type: 'image/png' }))
    body.append('_payload', JSON.stringify({ alt: `Receipt: ${tag}-hire.png`, private: true }))
    const res = await api('/media', adminToken, { method: 'POST', body })
    expect(res.status).toBe(201)
    const file = `/media/file/${((await res.json()) as { doc: { filename: string } }).doc.filename}`
    expect((await api(file)).status).toBe(403)
    expect((await api(file, doorToken)).status).toBe(403)
    expect((await api(file, adminToken)).status).toBe(200)
  })

  it('serves site photos but does not let visitors browse the photo library', async () => {
    const poster = await photo('poster')
    const live = await event('Poster', 'published', poster.id)
    expect((await api(`/media/file/${poster.filename}`)).status).toBe(200)
    expect((await api('/media')).status).toBe(403)
    expect((await api(`/media/${poster.id}`)).status).toBe(403)
    expect((await api('/media', doorToken)).status).toBe(403)
    expect((await api('/media', adminToken)).status).toBe(200)

    const shown = (await (await api(`/events/${live.id}?depth=1`)).json()) as { image?: { url?: string } }
    expect(shown.image?.url).toContain(poster.filename)
  })

  it("keeps everything unannounced, and the team's venue notes, from door staff", async () => {
    const secret = await event('Headliner', 'draft')
    const page = await payload.create({ collection: 'pages', data: { title: `Plan ${tag}`, slug: `plan-${tag}`, _status: 'draft' }, draft: true })
    const gallery = await payload.create({ collection: 'galleries', data: { title: `Gallery ${tag}`, event: secret.id } })
    const venue = await payload.create({ collection: 'venues', data: { name: `Venue ${tag}`, teamNotes: { contact: `Call ${tag}` } } })

    for (const [path, ok] of [[`/events/${secret.id}?draft=true`, 200], [`/pages/${page.id}?draft=true`, 200], [`/galleries/${gallery.id}`, 200], ['/events/versions', 200], ['/pages/versions', 200]] as const) {
      expect((await api(path, adminToken)).status, `admin ${path}`).toBe(ok)
      for (const token of [undefined, doorToken]) {
        expect([403, 404], `${token ? 'door' : 'visitor'} ${path}`).toContain((await api(path, token)).status)
      }
    }
    for (const list of ['events', 'pages', 'galleries']) {
      const query = `/${list}?draft=true&limit=100&where[title][contains]=${tag}`
      expect(((await (await api(query, adminToken)).json()) as { totalDocs: number }).totalDocs, `admin ${list}`).toBeGreaterThan(0)
      const seen = await (await api(query, doorToken)).text()
      for (const title of ['Headliner', 'Plan', 'Gallery']) expect(seen, `door ${list}`).not.toContain(`${title} ${tag}`)
    }
    expect(await (await api(`/venues/${venue.id}`, adminToken)).text()).toContain(`Call ${tag}`)
    expect(await (await api(`/venues/${venue.id}`, doorToken)).text()).not.toContain(`Call ${tag}`)
  })

  it('lets only admins unlock a login after too many wrong passwords', async () => {
    const unlock = (token?: string) =>
      api('/users/unlock', token, {
        method: 'POST',
        body: JSON.stringify({ email: `admin-${tag}@example.com` }),
        headers: { 'Content-Type': 'application/json' },
      })
    expect((await unlock()).status).toBe(403)
    expect((await unlock(doorToken)).status).toBe(403)
    expect((await unlock(adminToken)).status).toBe(200)
  })

  it('answers badly shaped new-event requests with a plain 400', async () => {
    const quiet = vi.spyOn(payload.logger, 'error')
    for (const body of ['null', '[]', '"x"', '{"title":5}', '{"lineup":"x"}', '{"lineup":[null]}', '{"tickets":{"mode":"tiers","tiers":[null]}}', '{"venue":{"newVenue":null}}', '{oops']) {
      const res = await api('/admin/new-event', adminToken, { method: 'POST', body, headers: { 'Content-Type': 'application/json' } })
      expect(res.status, body).toBe(400)
    }
    expect(quiet).not.toHaveBeenCalled()
  })

  it('treats impossible report dates as no date', async () => {
    for (const day of ['0000-00-00', '9999-99-99', '2027-02-31', "1' OR 1=1"]) {
      const res = await api(`/accounting/export.csv?from=${encodeURIComponent(day)}&to=${encodeURIComponent(day)}`, adminToken)
      expect(res.status, day).toBe(200)
    }
  })

  it('emails a password reset link that works', async () => {
    const send = vi.spyOn(payload.email, 'sendEmail').mockResolvedValue(undefined as never)
    const token = await payload.forgotPassword({ collection: 'users', data: { email: `admin-${tag}@example.com` } })
    expect(send).toHaveBeenCalledOnce()
    expect(String(send.mock.calls[0][0].html)).toMatch(new RegExp(`href="https?://[^/"]+/admin/reset/${token}"`))
    send.mockRestore()
  })
})
