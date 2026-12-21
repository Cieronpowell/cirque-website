import { afterEach, describe, expect, it, vi } from 'vitest'

import { SECURITY_HEADERS } from '@/lib/securityHeaders'
import { accountingCsv, isoDay, summarize } from '@/lib/ticketing/accounting'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

describe('security headers', () => {
  const everywhere = Object.fromEntries(SECURITY_HEADERS[0].headers.map((h) => [h.key, h.value]))

  it('cover every path and stop other sites framing ours', () => {
    expect(SECURITY_HEADERS[0].source).toBe('/:path*')
    expect(everywhere['Content-Security-Policy']).toContain("frame-ancestors 'self'")
    expect(everywhere['X-Content-Type-Options']).toBe('nosniff')
    expect(everywhere['Strict-Transport-Security']).toMatch(/max-age=\d{8}/)
  })
  it('leave the camera on for the door scanner', () => {
    expect(everywhere['Permissions-Policy']).toContain('camera=(self)')
  })
})

describe('login cookie', () => {
  it.each([
    ['https://cirquewhis.com', true],
    ['http://localhost:3000', false],
  ])('on %s is Secure: %s', async (url, secure) => {
    vi.stubEnv('SITE_URL', url)
    vi.resetModules()
    const { Users } = await import('@/collections/Users')
    expect(Users.auth).toMatchObject({ cookies: { sameSite: 'Lax', secure } })
  })
})

describe('accounts report days', () => {
  it('accepts only real days', () => {
    expect(isoDay('2027-02-28')).toBe('2027-02-28')
    for (const bad of ['2027-02-30', '0000-00-00', '9999-99-99', '2027-1-1', '', null, undefined]) expect(isoDay(bad)).toBeNull()
  })
  it('puts a late show on its Whistler day, not the next day', () => {
    const report = summarize([{ event: 1, status: 'paid', total: 20, ticketCount: 1 }], [], { '1': { title: 'Late', date: '2027-01-17T06:00:00Z' } })
    expect(accountingCsv(report)).toContain('Late,2027-01-16')
  })
})
