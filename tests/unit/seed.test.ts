import { describe, expect, it, vi } from 'vitest'

vi.mock('payload', () => ({ getPayload: vi.fn() }))
vi.mock('@/payload.config', () => ({ default: {} }))
vi.mock('../../src/payload.config', () => ({ default: {} }))

const { seedAdminCredentials } = await import('@/seed/index')

describe('seedAdminCredentials', () => {
  it('allows the default dev login for the local database', () => {
    expect(seedAdminCredentials({ NODE_ENV: 'development' }).password).toBe('change-me-please')
  })
  it('refuses to seed the Cloudflare database without a strong password', () => {
    expect(() => seedAdminCredentials({ NODE_ENV: 'production' })).toThrow(/SEED_ADMIN_PASSWORD/)
    expect(() => seedAdminCredentials({ NODE_ENV: 'production', SEED_ADMIN_PASSWORD: 'short' })).toThrow()
    expect(() =>
      seedAdminCredentials({ NODE_ENV: 'production', SEED_ADMIN_PASSWORD: 'change-me-please' }),
    ).toThrow()
  })
  it('uses the provided strong password', () => {
    const c = seedAdminCredentials({ NODE_ENV: 'production', SEED_ADMIN_PASSWORD: 'a-long-strong-pass', SEED_ADMIN_EMAIL: 'me@cirque.ca' })
    expect(c).toEqual({ email: 'me@cirque.ca', password: 'a-long-strong-pass' })
  })
})
