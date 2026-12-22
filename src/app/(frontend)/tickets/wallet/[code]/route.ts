import { getClient } from '@/lib/data'
import { isFeatureOn } from '@/lib/featureFlags'
import { createRateLimiter } from '@/lib/rateLimit'
import { isTicketCode } from '@/lib/ticketing/codes'
import { walletFromEnv } from '@/lib/wallet/signer'
import { walletPassFor } from '@/lib/wallet/ticket'

export const dynamic = 'force-dynamic'

// Signing takes some work, so one ticket's pass can't be fetched over and over. Counted per ticket,
// not per address, because a whole crowd can share the venue's Wi-Fi.
const allow = createRateLimiter({ limit: 10, windowMs: 60_000 })

/** The Apple Wallet pass for one ticket. Like the QR image, knowing the ticket's code is the key to it. */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const signer = walletFromEnv()
  if (!signer) return new Response('Not found', { status: 404 })
  const { code } = await params
  // Before the limiter, so junk addresses don't fill its memory.
  if (!isTicketCode(code)) return new Response('Not found', { status: 404 })
  const payload = await getClient()
  if (!(await isFeatureOn(payload, 'appleWallet'))) return new Response('Not found', { status: 404 })
  if (!allow(code)) return new Response('Too many tries. Please wait a minute.', { status: 429 })
  const pass = await walletPassFor(payload, code, signer)
  if (!pass) return new Response('This ticket is not valid any more, or was already used.', { status: 404 })
  return new Response(new Uint8Array(pass), {
    headers: {
      'content-type': 'application/vnd.apple.pkpass',
      'content-disposition': 'attachment; filename="cirque-ticket.pkpass"',
      // Always fresh, so adding it again picks up a changed time or venue.
      'cache-control': 'private, no-store',
    },
  })
}
