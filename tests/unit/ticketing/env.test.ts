import { describe, expect, it } from 'vitest'

import { paymentMode, siteUrl, squareFromEnv } from '@/lib/ticketing/env'

describe('paymentMode', () => {
  it('uses real Square only with a token and location', () => {
    expect(paymentMode({ SQUARE_ENVIRONMENT: 'production', SQUARE_ACCESS_TOKEN: 't', SQUARE_LOCATION_ID: 'l' })).toBe('production')
    expect(paymentMode({ SQUARE_ENVIRONMENT: 'sandbox', SQUARE_ACCESS_TOKEN: 't', SQUARE_LOCATION_ID: 'l' })).toBe('sandbox')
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
    expect(squareFromEnv({ SQUARE_ENVIRONMENT: 'sandbox', SQUARE_ACCESS_TOKEN: 't', SQUARE_LOCATION_ID: 'l' })).not.toBeNull()
  })
})

describe('siteUrl', () => {
  it('prefers SITE_URL and trims trailing slashes', () => {
    expect(siteUrl({ SITE_URL: 'https://cirque.ca/' })).toBe('https://cirque.ca')
    expect(siteUrl({})).toBe('http://localhost:3000')
  })
})
