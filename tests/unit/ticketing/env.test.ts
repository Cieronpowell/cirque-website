import { describe, expect, it, vi } from 'vitest'

import { cardFormConfig, paymentMode, siteUrl, squareFromEnv, standInUrl } from '@/lib/ticketing/env'

describe('paymentMode', () => {
  it('uses real Square only with a token and location', () => {
    expect(paymentMode({ SQUARE_ENVIRONMENT: 'production', SQUARE_ACCESS_TOKEN: 't', SQUARE_LOCATION_ID: 'l', SQUARE_APPLICATION_ID: 'a' })).toBe('production')
    expect(paymentMode({ SQUARE_ENVIRONMENT: 'sandbox', SQUARE_ACCESS_TOKEN: 't', SQUARE_LOCATION_ID: 'l', SQUARE_APPLICATION_ID: 'a' })).toBe('sandbox')
    expect(paymentMode({ SQUARE_ENVIRONMENT: 'production', SQUARE_ACCESS_TOKEN: 't' })).toBe('off')
    expect(paymentMode({})).toBe('off')
  })

  it('allows the fake checkout only on localhost, when explicitly allowed, without a Square token', () => {
    const fake = { SQUARE_ENVIRONMENT: 'fake', ALLOW_FAKE_PAYMENTS: '1' }
    expect(paymentMode(fake)).toBe('fake')
    expect(paymentMode({ ...fake, SITE_URL: 'http://127.0.0.1:8787' })).toBe('fake')
    expect(paymentMode({ SQUARE_ENVIRONMENT: 'fake' })).toBe('off')
    expect(paymentMode({ ...fake, SQUARE_ACCESS_TOKEN: 'real' })).toBe('off')
    expect(paymentMode({ ...fake, SITE_URL: 'https://cirquewhis.com' })).toBe('off')
    expect(paymentMode({ ...fake, SITE_URL: 'https://localhost.evil.com' })).toBe('off')
  })

  it('builds a client only for real Square', () => {
    expect(squareFromEnv({ SQUARE_ENVIRONMENT: 'fake', ALLOW_FAKE_PAYMENTS: '1' })).toBeNull()
    expect(squareFromEnv({ SQUARE_ENVIRONMENT: 'sandbox', SQUARE_ACCESS_TOKEN: 't', SQUARE_LOCATION_ID: 'l', SQUARE_APPLICATION_ID: 'a' })).not.toBeNull()
  })
})

describe('the stand-in Square', () => {
  const keys = { SQUARE_ACCESS_TOKEN: 't', SQUARE_LOCATION_ID: 'l', SQUARE_APPLICATION_ID: 'a' }
  const ok = { ...keys, SQUARE_ENVIRONMENT: 'sandbox', ALLOW_FAKE_PAYMENTS: '1', SITE_URL: 'http://localhost:3100', STAND_IN_URL: 'http://localhost:4010' }

  it('is used in sandbox mode on this computer', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ order: { id: 'o' } }))
    expect(paymentMode(ok)).toBe('sandbox')
    await squareFromEnv(ok)!.getOrder('o')
    expect(fetch.mock.calls[0][0]).toBe('http://localhost:4010/v2/orders/o')
    await squareFromEnv({ ...ok, STAND_IN_URL: undefined })!.getOrder('o')
    expect(fetch.mock.calls[1][0]).toBe('https://connect.squareupsandbox.com/v2/orders/o')
    fetch.mockRestore()
  })

  it.each([
    ['on a public site', { SITE_URL: 'https://dev.cirquewhis.com' }],
    ['without pretend payments allowed', { ALLOW_FAKE_PAYMENTS: undefined }],
    ['somewhere else on the internet', { STAND_IN_URL: 'https://localhost.evil.com' }],
    ['with a login hidden in the address', { STAND_IN_URL: 'http://localhost:4010@evil.com' }],
  ])('is refused %s, and sales switch off', (_, change) => {
    const env = { ...ok, ...change }
    expect(standInUrl(env)).toBeNull()
    expect(paymentMode(env)).toBe('off')
    expect(squareFromEnv(env)).toBeNull()
  })

  it('never takes payments for a site using real Square', () => {
    expect(paymentMode({ ...ok, SQUARE_ENVIRONMENT: 'production' })).toBe('off')
  })
})

describe('cardFormConfig', () => {
  const real = { SQUARE_ACCESS_TOKEN: 'secret', SQUARE_LOCATION_ID: 'L1', SQUARE_APPLICATION_ID: 'sandbox-sq0idb-x' }
  it('gives the card form only public values', () => {
    const cfg = cardFormConfig({ ...real, SQUARE_ENVIRONMENT: 'sandbox' })
    expect(cfg).toEqual({ kind: 'square', environment: 'sandbox', applicationId: 'sandbox-sq0idb-x', locationId: 'L1' })
    expect(JSON.stringify(cfg)).not.toContain('secret')
  })
  it('is off without an application ID, and fake in fake mode', () => {
    expect(cardFormConfig({ ...real, SQUARE_APPLICATION_ID: '', SQUARE_ENVIRONMENT: 'production' })).toBeNull()
    expect(cardFormConfig({ SQUARE_ENVIRONMENT: 'fake', ALLOW_FAKE_PAYMENTS: '1' })).toEqual({ kind: 'fake' })
  })
})

describe('siteUrl', () => {
  it('prefers SITE_URL and trims trailing slashes', () => {
    expect(siteUrl({ SITE_URL: 'https://cirque.ca/' })).toBe('https://cirque.ca')
    expect(siteUrl({})).toBe('http://localhost:3000')
  })
})
