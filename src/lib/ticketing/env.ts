import { createSquareClient, type SquareClient } from './square'

export type PaymentMode = 'production' | 'sandbox' | 'fake' | 'off'

/**
 * How the site takes payments, from environment variables:
 * - SQUARE_ENVIRONMENT=production|sandbox with SQUARE_ACCESS_TOKEN, SQUARE_LOCATION_ID and
 *   SQUARE_APPLICATION_ID (for the card form on the event page): real Square.
 * - SQUARE_ENVIRONMENT=fake: a pretend checkout for local development and automated tests.
 *   Needs ALLOW_FAKE_PAYMENTS=1 and a localhost SITE_URL, and is refused when a Square access
 *   token is set, so a misconfigured deploy can't hand out free tickets.
 * - anything else: online sales are off and the buy form says so.
 */
export function paymentMode(env: Record<string, string | undefined> = process.env): PaymentMode {
  const mode = env.SQUARE_ENVIRONMENT
  if (mode === 'fake') {
    const local = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(siteUrl(env))
    return env.ALLOW_FAKE_PAYMENTS === '1' && local && !env.SQUARE_ACCESS_TOKEN ? 'fake' : 'off'
  }
  if ((mode === 'production' || mode === 'sandbox') && env.SQUARE_ACCESS_TOKEN && env.SQUARE_LOCATION_ID && env.SQUARE_APPLICATION_ID)
    return mode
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

/** What the card form on the event page needs. These are public by design; the access token is not. */
export type CardFormConfig =
  | { kind: 'square'; environment: 'production' | 'sandbox'; applicationId: string; locationId: string }
  | { kind: 'fake' }
  | null

export function cardFormConfig(env: Record<string, string | undefined> = process.env): CardFormConfig {
  const mode = paymentMode(env)
  if (mode === 'fake') return { kind: 'fake' }
  if (mode === 'off') return null
  return { kind: 'square', environment: mode, applicationId: env.SQUARE_APPLICATION_ID!, locationId: env.SQUARE_LOCATION_ID! }
}
