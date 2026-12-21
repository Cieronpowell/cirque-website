import type { Payload } from 'payload'

import { walletFromEnv } from '../wallet/signer'
import { paymentMode, siteUrl, squareFromEnv } from './env'
import type { TicketingDeps } from './service'

export function ticketingDeps(payload: Payload, env: Record<string, string | undefined> = process.env): TicketingDeps {
  return {
    payload,
    square: squareFromEnv(env),
    mode: paymentMode(env),
    siteUrl: siteUrl(env),
    appleWallet: walletFromEnv(env) !== null,
  }
}

/** Must match the URL saved in the Square webhook subscription exactly. */
export function webhookUrl(env: Record<string, string | undefined> = process.env) {
  return env.SQUARE_WEBHOOK_URL || `${siteUrl(env)}/api/square/webhook`
}
