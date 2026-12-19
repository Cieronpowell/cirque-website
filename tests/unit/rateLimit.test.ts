import { describe, expect, it } from 'vitest'

import { clientIp, createRateLimiter } from '@/lib/rateLimit'

describe('createRateLimiter', () => {
  it('allows up to the limit in a window, then blocks', () => {
    const allow = createRateLimiter({ limit: 2, windowMs: 1000 })
    expect([allow('a', 0), allow('a', 1), allow('a', 2)]).toEqual([true, true, false])
  })
  it('counts each key separately', () => {
    const allow = createRateLimiter({ limit: 1, windowMs: 1000 })
    expect(allow('a', 0)).toBe(true)
    expect(allow('b', 0)).toBe(true)
  })
  it('resets after the window', () => {
    const allow = createRateLimiter({ limit: 1, windowMs: 1000 })
    allow('a', 0)
    expect(allow('a', 500)).toBe(false)
    expect(allow('a', 1000)).toBe(true)
  })
})

describe('clientIp', () => {
  const h = (o: Record<string, string>) => new Headers(o)
  it('prefers the Cloudflare header', () => {
    expect(clientIp(h({ 'cf-connecting-ip': '1.1.1.1', 'x-forwarded-for': '2.2.2.2' }))).toBe('1.1.1.1')
  })
  it('takes the first forwarded address', () => {
    expect(clientIp(h({ 'x-forwarded-for': '2.2.2.2, 10.0.0.1' }))).toBe('2.2.2.2')
  })
  it('falls back to unknown', () => {
    expect(clientIp(h({}))).toBe('unknown')
  })
})
