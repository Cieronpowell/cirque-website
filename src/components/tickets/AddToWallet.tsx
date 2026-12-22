import { walletPassPath } from '@/lib/wallet/device'

/**
 * A plain text link on purpose: Apple doesn't allow home-made versions of its Wallet badge, and the
 * official artwork needs the Cirque to accept Apple's licence first (docs/ticketing.md).
 * Not next/link, because Safari has to open the pass file itself.
 */
export function AddToWallet({ code, label }: { code: string; label: string }) {
  return (
    <a
      href={walletPassPath(code)}
      aria-label={`Add to Apple Wallet: ${label}`}
      className="mt-3 inline-flex min-h-11 items-center font-bold text-circus underline underline-offset-4 hover:no-underline"
    >
      Add to Apple Wallet
    </a>
  )
}
