// @vitest-environment node
import { createLocalReq, getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { loadContactsFor, loadRelatedPages } from '@/lib/admin/contacts'
import config from '@/payload.config'
import type { User } from '@/payload-types'

let payload: Payload
let admin: User
let door: User
const tokens: Record<string, string> = {}
const tag = `int-contacts-${Date.now()}`

const api = async (path: string, token?: string, init: RequestInit = {}) =>
  handleEndpoints({
    config,
    request: new Request(`http://localhost:3000/api${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `JWT ${token}` } : {}) },
    }),
  })
const reqAs = (user: User | null) => createLocalReq({ user: user ?? undefined }, payload)

const switchContacts = (on: boolean) =>
  payload.updateGlobal({ slug: 'feature-flags', data: { enabled: on ? ['contacts'] : [] } })

describe('Contacts book', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    await switchContacts(true)
    for (const role of ['admin', 'door'] as const) {
      const login = { email: `${role}-${tag}@example.com`, password: 'a-long-pass-1' }
      const user = await payload.create({ collection: 'users', data: { ...login, role } })
      tokens[role] = (await payload.login({ collection: 'users', data: login })).token!
      if (role === 'admin') admin = { ...user, collection: 'users' }
      else door = { ...user, collection: 'users' }
    }
  })

  afterAll(async () => {
    await switchContacts(false)
    await payload.delete({ collection: 'contacts', where: { name: { contains: tag } } })
    for (const collection of ['venues', 'djs', 'team-members'] as const) {
      await payload.delete({ collection, where: { name: { contains: tag } } })
    }
    await payload.delete({ collection: 'users', where: { email: { contains: tag } } })
  })

  it('links one person to a venue, a DJ and a team member, from both sides', async () => {
    const venue = await payload.create({ collection: 'venues', data: { name: `Room ${tag}` } })
    const dj = await payload.create({ collection: 'djs', data: { name: `DJ ${tag}` } })
    const member = await payload.create({ collection: 'team-members', data: { name: `Member ${tag}` } })
    const sam = await payload.create({
      collection: 'contacts',
      data: { name: `Sam ${tag}`, phone: '604-555-0100', venues: [venue.id], djs: [dj.id], teamMembers: [member.id] },
    })
    expect(sam.kind).toBe('venue')

    expect(await loadRelatedPages(payload, { venues: [venue.id], djs: [dj.id], teamMembers: [member.id] })).toEqual([
      { key: `venues-${venue.id}`, name: venue.name, kind: 'Venue', href: `/admin/collections/venues/${venue.id}/overview` },
      { key: `djs-${dj.id}`, name: dj.name, kind: 'DJ', href: `/admin/collections/djs/${dj.id}/overview` },
      { key: `team-members-${member.id}`, name: member.name, kind: 'Team', href: `/admin/collections/team-members/${member.id}` },
    ])

    const req = await reqAs(admin)
    for (const [collection, id] of [['venues', venue.id], ['djs', dj.id], ['team-members', member.id]] as const) {
      expect((await loadContactsFor(req, collection, id))?.map((c) => c.id)).toEqual([sam.id])
      const doc = await payload.findByID({ collection, id, depth: 1, user: admin, overrideAccess: false })
      expect(doc.contacts?.docs?.map((c) => (typeof c === 'object' ? c.phone : c))).toEqual(['604-555-0100'])
    }

    // Deleting the venue drops the link but keeps the person.
    await payload.delete({ collection: 'venues', id: venue.id })
    const after = await payload.findByID({ collection: 'contacts', id: sam.id, depth: 0 })
    expect(after.venues).toEqual([])
    expect(after.djs).toEqual([dj.id])
  })

  it('keeps contacts that are not linked to anything, like a supplier', async () => {
    const supplier = await payload.create({ collection: 'contacts', data: { name: `Lights Ltd ${tag}`, kind: 'supplier' } })
    expect(supplier.kind).toBe('supplier')
    const someone = await payload.create({ collection: 'contacts', data: { name: `Someone ${tag}` } })
    expect(someone.kind).toBe('other')
    // A later edit doesn't undo the type that was picked.
    const edited = await payload.update({ collection: 'contacts', id: supplier.id, data: { phone: '604-555-0111' } })
    expect(edited.kind).toBe('supplier')
  })

  it('works out the type when an unlinked contact gets its first link, but leaves a chosen Other alone', async () => {
    const venue = await payload.create({ collection: 'venues', data: { name: `Later ${tag}` } })
    const late = await payload.create({ collection: 'contacts', data: { name: `Late ${tag}` } })
    expect(late.kind).toBe('other')
    // The admin form sends the stored type back with every save.
    const linked = await payload.update({ collection: 'contacts', id: late.id, data: { kind: 'other', venues: [venue.id] } })
    expect(linked.kind).toBe('venue')

    await payload.update({ collection: 'contacts', id: late.id, data: { kind: 'other' } })
    const again = await payload.update({ collection: 'contacts', id: late.id, data: { kind: 'other', phone: '604-555-0122' } })
    expect(again.kind).toBe('other')
  })

  it('rejects a website that is not a web address', async () => {
    await expect(
      payload.create({ collection: 'contacts', data: { name: `Bad ${tag}`, website: 'javascript:alert(1)' } }),
    ).rejects.toThrow(/website/i)
  })

  it('is closed to visitors and door staff, however they ask', async () => {
    const venue = await payload.create({ collection: 'venues', data: { name: `Private ${tag}` } })
    const secret = await payload.create({
      collection: 'contacts',
      data: { name: `Secret ${tag}`, phone: '604-555-0199', venues: [venue.id] },
    })
    for (const token of [undefined, tokens.door]) {
      expect((await api('/contacts', token)).status).toBe(403)
      expect((await api(`/contacts/${secret.id}`, token)).status).toBe(403)
      expect((await api('/contacts', token, { method: 'POST', body: JSON.stringify({ name: `Hacked ${tag}` }) })).status).toBe(403)
      expect((await api(`/contacts/${secret.id}`, token, { method: 'PATCH', body: '{"name":"Hacked"}' })).status).toBe(403)
      expect((await api(`/contacts/${secret.id}`, token, { method: 'DELETE' })).status).toBe(403)

      const text = await (await api(`/venues/${venue.id}?depth=2`, token)).text()
      expect(text).toContain(`Private ${tag}`)
      expect(text).not.toContain('"contacts"')
      expect(text).not.toContain('604-555-0199')
      // Searching venues by a contact's number must not confirm a guess.
      const guess = await api(`/venues?where[contacts.phone][equals]=604-555-0199`, token)
      expect(await guess.text()).not.toContain(`Private ${tag}`)
    }
    expect((await api(`/contacts/${secret.id}`, tokens.admin)).status).toBe(200)
    expect(await loadContactsFor(await reqAs(door), 'venues', venue.id)).toBeNull()
    expect(await loadContactsFor(await reqAs(null), 'venues', venue.id)).toBeNull()
  })

  it('disappears for admins too while the feature is off, and comes back with nothing lost', async () => {
    const venue = await payload.create({ collection: 'venues', data: { name: `Flagged ${tag}` } })
    const c = await payload.create({ collection: 'contacts', data: { name: `Kept ${tag}`, venues: [venue.id] } })
    await switchContacts(false)
    expect((await api(`/contacts/${c.id}`, tokens.admin)).status).toBe(403)
    expect((await api('/contacts', tokens.admin, { method: 'POST', body: JSON.stringify({ name: `New ${tag}` }) })).status).toBe(403)
    expect(await loadContactsFor(await reqAs(admin), 'venues', venue.id)).toBeNull()
    expect(await (await api(`/venues/${venue.id}`, tokens.admin)).json()).not.toHaveProperty('contacts')

    await switchContacts(true)
    expect((await api(`/contacts/${c.id}`, tokens.admin)).status).toBe(200)
    expect(await loadContactsFor(await reqAs(admin), 'venues', venue.id)).toHaveLength(1)
  })
})
