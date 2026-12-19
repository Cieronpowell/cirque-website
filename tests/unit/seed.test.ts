import { describe, expect, it, vi } from 'vitest'

vi.mock('payload', () => ({ getPayload: vi.fn() }))
vi.mock('@/payload.config', () => ({ default: {} }))
vi.mock('../../src/payload.config', () => ({ default: {} }))

const { seedAdminCredentials } = await import('@/seed/index')

describe('seedAdminCredentials', () => {
  it('allows the default dev login for a local SQLite file', () => {
    expect(seedAdminCredentials({ DATABASE_URL: 'file:./cirque.db' }).password).toBe('change-me-please')
  })
  it('refuses to seed a remote database without a strong password', () => {
    expect(() => seedAdminCredentials({ DATABASE_URL: 'postgres://x' })).toThrow(/SEED_ADMIN_PASSWORD/)
    expect(() => seedAdminCredentials({ DATABASE_URL: 'postgres://x', SEED_ADMIN_PASSWORD: 'short' })).toThrow()
  })
  it('refuses in production even for a file database', () => {
    expect(() => seedAdminCredentials({ DATABASE_URL: 'file:x', NODE_ENV: 'production' })).toThrow()
  })
  it('uses the provided strong password', () => {
    const c = seedAdminCredentials({ DATABASE_URL: 'postgres://x', SEED_ADMIN_PASSWORD: 'a-long-strong-pass', SEED_ADMIN_EMAIL: 'me@cirque.ca' })
    expect(c).toEqual({ email: 'me@cirque.ca', password: 'a-long-strong-pass' })
  })
})
