// @vitest-environment node
import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { designForVisitor, pickedDesign } from '@/designs'
import { LESS_MOTION_COOKIE } from '@/designs/lessMotion'
import type { DesignKey } from '@/designs/list'
import config from '@/payload.config'

const jar = vi.hoisted(() => new Map<string, string>())
vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: (k: string) => (jar.has(k) ? { value: jar.get(k) } : undefined) }) }))
// Loading the real designs would pull in the whole site; which one was asked for is what matters here.
vi.mock('@/designs/basic', () => ({ default: { Home: 'basic' } }))
vi.mock('@/designs/last-light', () => ({ default: { Home: 'last-light' } }))
vi.mock('@/designs/burn-the-bill', () => ({ default: { Home: 'burn-the-bill' } }))
vi.mock('@/designs/the-ring', () => ({ default: { Home: 'the-ring' } }))
vi.mock('@/designs/whats-the-damage', () => ({ default: { Home: 'whats-the-damage' } }))
vi.mock('@/designs/house-lights', () => ({ default: { Home: 'house-lights', Backdrop: 'tent' } }))
vi.mock('@/designs/white-label', () => ({ default: { Home: 'white-label' } }))

let payload: Payload
const tag = `design-${Date.now()}`
const password = 'a-long-pass-1'
const roles = ['superadmin', 'admin', 'door'] as const
const tokens = {} as Record<(typeof roles)[number], string>

const api = async (token?: string, body?: unknown) =>
  handleEndpoints({
    config,
    request: new Request('http://localhost:3000/api/globals/homepage-design', {
      method: body ? 'POST' : 'GET',
      body: body ? JSON.stringify(body) : undefined,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `JWT ${token}` } : {}) },
    }),
  })
const pick = (design: DesignKey) => payload.updateGlobal({ slug: 'homepage-design', data: { design } })

describe('homepage design', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    for (const role of roles) {
      const email = `${role}-${tag}@example.com`
      await payload.create({ collection: 'users', data: { email, password, role } })
      tokens[role] = (await payload.login({ collection: 'users', data: { email, password } })).token!
    }
  })
  beforeEach(async () => {
    jar.clear()
    await pick('basic')
  })
  afterAll(async () => {
    await pick('basic')
    await payload.delete({ collection: 'users', where: { email: { contains: tag } } })
  })

  it('lets only super admins see or change it', async () => {
    for (const token of [undefined, tokens.door, tokens.admin]) {
      expect((await api(token)).status).toBe(403)
      expect((await api(token, { design: 'last-light' })).status).toBe(403)
    }
    expect(await pickedDesign(payload)).toBe('basic')
    expect((await api(tokens.superadmin, { design: 'last-light' })).status).toBe(200)
    expect(await pickedDesign(payload)).toBe('last-light')
  })

  it('counts a design that no longer exists as the basic site', async () => {
    await pick('last-light')
    expect((await api(tokens.superadmin, { design: 'retired' })).status).toBe(200)
    expect(await pickedDesign(payload)).toBe('basic')
    const saved = (design: unknown) => pickedDesign({ findGlobal: async () => ({ design }) } as unknown as Payload)
    expect(await saved('retired')).toBe('basic')
    expect(await saved(undefined)).toBe('basic')
  })

  it('shows the basic site, and says so in the log, when the database cannot answer', async () => {
    const error = vi.fn()
    const broken = { findGlobal: async () => Promise.reject(new Error('no such table')), logger: { error } } as unknown as Payload
    expect(await pickedDesign(broken)).toBe('basic')
    expect(error).toHaveBeenCalledTimes(1)
  })

  it('shows visitors the picked design, whole', async () => {
    await pick('house-lights')
    expect(await designForVisitor()).toEqual({ Home: 'house-lights', Backdrop: 'tent', picked: 'house-lights' })
  })

  it('always shows the basic site to a device that asks for less motion', async () => {
    await pick('house-lights')
    jar.set(LESS_MOTION_COOKIE, '1')
    expect(await designForVisitor()).toEqual({ Home: 'basic', picked: 'house-lights' })
  })
})
