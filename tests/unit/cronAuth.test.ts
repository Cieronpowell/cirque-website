import { describe, expect, it } from 'vitest'

import { cronToken, isCronRequest } from '@/lib/cronAuth'

describe('cron auth', () => {
  it('derives a stable hex token from the secret that differs per secret', async () => {
    const a = await cronToken('secret-a')
    expect(a).toMatch(/^[0-9a-f]{64}$/)
    expect(await cronToken('secret-a')).toBe(a)
    expect(await cronToken('secret-b')).not.toBe(a)
    expect(a).not.toContain('secret-a')
  })

  it('accepts only the right token with the Cron scheme', async () => {
    const token = await cronToken('s3cret')
    expect(await isCronRequest(`Cron ${token}`, 's3cret')).toBe(true)
    expect(await isCronRequest(`Cron ${token}`, 'other')).toBe(false)
    expect(await isCronRequest(`Bearer ${token}`, 's3cret')).toBe(false)
    expect(await isCronRequest(`Cron ${token.slice(1)}`, 's3cret')).toBe(false)
    expect(await isCronRequest(null, 's3cret')).toBe(false)
    expect(await isCronRequest(`Cron ${token}`, undefined)).toBe(false)
  })
})
