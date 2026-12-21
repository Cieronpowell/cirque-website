/**
 * Whether to offer Apple Wallet on this device, from its user agent. iPads call themselves
 * Macintosh, and a Mac can open a pass and send it to the owner's iPhone, so both count.
 */
export function canUseAppleWallet(userAgent: string | null | undefined) {
  return /iPhone|iPad|iPod|Macintosh/.test(userAgent ?? '')
}

export const walletPassPath = (code: string) => `/tickets/wallet/${code}`
