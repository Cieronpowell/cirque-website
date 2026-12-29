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
 *
 * STAND_IN_URL points sandbox mode at the stand-in Square the e2e tests run. Set anywhere it isn't
 * allowed, it switches sales off rather than sending payments to the wrong place.
 */
export function paymentMode(env: Record<string, string | undefined> = process.env): PaymentMode {
  const mode = env.SQUARE_ENVIRONMENT
  if (mode === 'fake') return testingLocally(env) && !env.SQUARE_ACCESS_TOKEN ? 'fake' : 'off'
  if (env.STAND_IN_URL && !standInUrl(env)) return 'off'
  if ((mode === 'production' || mode === 'sandbox') && env.SQUARE_ACCESS_TOKEN && env.SQUARE_LOCATION_ID && env.SQUARE_APPLICATION_ID)
    return mode
  return 'off'
}

const LOCAL_URL = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/

/** Pretend payments need both a deliberate setting and a site that only this computer can open. */
function testingLocally(env: Record<string, string | undefined>) {
  return env.ALLOW_FAKE_PAYMENTS === '1' && LOCAL_URL.test(siteUrl(env))
}

/** Where the e2e tests' stand-in for Square and Resend is (tests/helpers/standIn), or null on any real site. */
export function standInUrl(env: Record<string, string | undefined> = process.env): string | null {
  const allowed = env.SQUARE_ENVIRONMENT === 'sandbox' && testingLocally(env)
  return allowed && env.STAND_IN_URL && LOCAL_URL.test(env.STAND_IN_URL) ? env.STAND_IN_URL : null
}

export function squareFromEnv(env: Record<string, string | undefined> = process.env): SquareClient | null {
  const mode = paymentMode(env)
  if (mode !== 'production' && mode !== 'sandbox') return null
  return createSquareClient({
    accessToken: env.SQUARE_ACCESS_TOKEN!,
    locationId: env.SQUARE_LOCATION_ID!,
    environment: mode,
    url: standInUrl(env) ?? undefined,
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
