// @vitest-environment node
import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { isFeatureOn } from '@/lib/featureFlags'
import type { User } from '@/payload-types'
import config from '@/payload.config'

let payload: Payload
const tag = `super-${Date.now()}`
const password = 'a-long-pass-1'
const users = {} as Record<'superadmin' | 'admin' | 'door', User>
const tokens = {} as Record<'superadmin' | 'admin' | 'door', string>

const api = async (path: string, token?: string, method = 'GET', body?: unknown) =>
  handleEndpoints({
    config,
    request: new Request(`http://localhost:3000/api${path}`, {
      method,
      body: body ? JSON.stringify(body) : undefined,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `JWT ${token}` } : {}) },
    }),
  })
const roleOf = async (id: number) => (await payload.findByID({ collection: 'users', id })).role

describe('super admins and feature switches', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    // In this order, so on an empty database the automatic first super admin is the one meant to be.
    for (const role of ['superadmin', 'admin', 'door'] as const) {
      const email = `${role}-${tag}@example.com`
      users[role] = await payload.create({ collection: 'users', data: { email, password, role } })
      tokens[role] = (await payload.login({ collection: 'users', data: { email, password } })).token!
    }
  })
  afterAll(async () => {
    await payload.updateGlobal({ slug: 'feature-flags', data: { enabled: [] } })
    await payload.delete({ collection: 'users', where: { email: { contains: tag } } })
  })

  it('lets only super admins see or switch features', async () => {
    for (const token of [undefined, tokens.door, tokens.admin]) {
      expect((await api('/globals/feature-flags', token)).status).toBe(403)
      expect((await api('/globals/feature-flags', token, 'POST', { enabled: ['appleWallet'] })).status).toBe(403)
    }
    expect(await isFeatureOn(payload, 'appleWallet')).toBe(false)

    expect((await api('/globals/feature-flags', tokens.superadmin, 'POST', { enabled: ['appleWallet'] })).status).toBe(200)
    expect(await isFeatureOn(payload, 'appleWallet')).toBe(true)
    expect((await api('/globals/feature-flags', tokens.superadmin, 'POST', { enabled: [] })).status).toBe(200)
    expect(await isFeatureOn(payload, 'appleWallet')).toBe(false)
  })

  it('drops switches for features that no longer exist', async () => {
    const res = await api('/globals/feature-flags', tokens.superadmin, 'POST', { enabled: ['retired', 'appleWallet'] })
    expect(res.status).toBe(200)
    expect((await payload.findGlobal({ slug: 'feature-flags' })).enabled).toEqual(['appleWallet'])
  })

  it('gives super admins everything admins have', async () => {
    expect((await api('/orders', tokens.superadmin)).status).toBe(200)
    expect((await api('/globals/ticketing-settings', tokens.superadmin)).status).toBe(200)
  })

  it('stops admins making themselves or anyone else a super admin', async () => {
    const promote = { role: 'superadmin' }
    expect((await api(`/users/${users.admin.id}`, tokens.admin, 'PATCH', promote)).status).toBe(400)
    expect((await api(`/users/${users.door.id}`, tokens.admin, 'PATCH', promote)).status).toBe(400)
    const created = await api('/users', tokens.admin, 'POST', { email: `new-${tag}@example.com`, password, ...promote })
    expect(created.status).toBe(400)
    expect(await roleOf(users.admin.id)).toBe('admin')
    expect(await roleOf(users.door.id)).toBe('door')
  })

  it('stops admins taking over, downgrading or deleting a super admin login', async () => {
    const path = `/users/${users.superadmin.id}`
    expect((await api(path, tokens.admin, 'PATCH', { password: 'taken-over-1' })).status).toBe(403)
    expect((await api(path, tokens.admin, 'PATCH', { role: 'admin' })).status).toBe(403)
    expect((await api(path, tokens.admin, 'DELETE')).status).toBe(403)
    expect(await roleOf(users.superadmin.id)).toBe('superadmin')
  })

  it('still lets admins manage other logins and their own', async () => {
    const res = await api('/users', tokens.admin, 'POST', { email: `helper-${tag}@example.com`, password, role: 'door' })
    expect(res.status).toBe(201)
    const { doc } = (await res.json()) as { doc: User }
    expect((await api(`/users/${doc.id}`, tokens.admin, 'PATCH', { role: 'admin' })).status).toBe(200)
    expect((await api(`/users/${doc.id}`, tokens.admin, 'DELETE')).status).toBe(200)
    expect((await api(`/users/${users.admin.id}`, tokens.admin, 'PATCH', { email: users.admin.email })).status).toBe(200)
  })

  it('always keeps one super admin, even when all of them are changed at once', async () => {
    const mine = `/users/${users.superadmin.id}`
    const second = await payload.create({
      collection: 'users',
      data: { email: `second-${tag}@example.com`, password, role: 'superadmin' },
    })
    const both = `/users?where[id][in]=${users.superadmin.id},${second.id}`

    expect((await api(mine, tokens.superadmin, 'PATCH', { role: 'admin' })).status).toBe(400)
    expect((await api(mine, tokens.superadmin, 'DELETE')).status).toBe(400)
    await api(both, tokens.superadmin, 'PATCH', { role: 'admin' })
    expect(await roleOf(users.superadmin.id)).toBe('superadmin')
    await payload.update({ collection: 'users', id: second.id, data: { role: 'superadmin' } })
    await api(both, tokens.superadmin, 'DELETE')
    expect(await roleOf(users.superadmin.id)).toBe('superadmin')
  })

  it('lets one super admin downgrade another', async () => {
    const other = await payload.create({
      collection: 'users',
      data: { email: `other-${tag}@example.com`, password, role: 'superadmin' },
    })
    expect((await api(`/users/${other.id}`, tokens.superadmin, 'PATCH', { role: 'admin' })).status).toBe(200)
    expect(await roleOf(other.id)).toBe('admin')
  })
})
