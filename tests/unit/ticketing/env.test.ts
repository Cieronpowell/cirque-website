import { describe, expect, it } from 'vitest'

import { paymentMode, siteUrl, squareFromEnv } from '@/lib/ticketing/env'

describe('paymentMode', () => {
  it('uses real Square only with a token and location', () => {
    expect(paymentMode({ SQUARE_ENVIRONMENT: 'production', SQUARE_ACCESS_TOKEN: 't', SQUARE_LOCATION_ID: 'l' })).toBe('production')
    expect(paymentMode({ SQUARE_ENVIRONMENT: 'sandbox', SQUARE_ACCESS_TOKEN: 't', SQUARE_LOCATION_ID: 'l' })).toBe('sandbox')
    expect(paymentMode({ SQUARE_ENVIRONMENT: 'production', SQUARE_ACCESS_TOKEN: 't' })).toBe('off')
    expect(paymentMode({})).toBe('off')
  })

  it('allows the fake checkout only when no Square token is set', () => {
    expect(paymentMode({ SQUARE_ENVIRONMENT: 'fake' })).toBe('fake')
    expect(paymentMode({ SQUARE_ENVIRONMENT: 'fake', SQUARE_ACCESS_TOKEN: 'real' })).toBe('off')
  })

  it('builds a client only for real Square', () => {
    expect(squareFromEnv({ SQUARE_ENVIRONMENT: 'fake' })).toBeNull()
    expect(squareFromEnv({ SQUARE_ENVIRONMENT: 'sandbox', SQUARE_ACCESS_TOKEN: 't', SQUARE_LOCATION_ID: 'l' })).not.toBeNull()
  })
})

describe('siteUrl', () => {
  it('prefers SITE_URL and trims trailing slashes', () => {
    expect(siteUrl({ SITE_URL: 'https://cirque.ca/' })).toBe('https://cirque.ca')
    expect(siteUrl({})).toBe('http://localhost:3000')
  })
})
