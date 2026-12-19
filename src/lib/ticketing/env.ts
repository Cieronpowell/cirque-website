import { createSquareClient, type SquareClient } from './square'

export type PaymentMode = 'production' | 'sandbox' | 'fake' | 'off'

/**
 * How the site takes payments, from environment variables:
 * - SQUARE_ENVIRONMENT=production|sandbox with SQUARE_ACCESS_TOKEN and SQUARE_LOCATION_ID: real Square.
 * - SQUARE_ENVIRONMENT=fake: a pretend checkout for local development and automated tests.
 *   Refused when a Square access token is also set, so it can't be switched on by accident in production.
 * - anything else: online sales are off and the buy form says so.
 */
export function paymentMode(env: Record<string, string | undefined> = process.env): PaymentMode {
  const mode = env.SQUARE_ENVIRONMENT
  if (mode === 'fake') return env.SQUARE_ACCESS_TOKEN ? 'off' : 'fake'
  if ((mode === 'production' || mode === 'sandbox') && env.SQUARE_ACCESS_TOKEN && env.SQUARE_LOCATION_ID) return mode
  return 'off'
}

export function squareFromEnv(env: Record<string, string | undefined> = process.env): SquareClient | null {
  const mode = paymentMode(env)
  if (mode !== 'production' && mode !== 'sandbox') return null
  return createSquareClient({
    accessToken: env.SQUARE_ACCESS_TOKEN!,
    locationId: env.SQUARE_LOCATION_ID!,
    environment: mode,
  })
}

/** Public address of the site, used in Square redirects and emails. */
export function siteUrl(env: Record<string, string | undefined> = process.env): string {
  return (env.SITE_URL || env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000').replace(/\/+$/, '')
}
