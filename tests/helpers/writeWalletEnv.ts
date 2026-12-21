import { testWalletEnv } from './walletCert'

/**
 * Prints throwaway Apple Wallet settings for the e2e server: `>> .dev.vars.test` in CI, `>> .env`
 * locally. Made fresh each time, so no key is ever committed.
 */
for (const [name, value] of Object.entries(testWalletEnv())) {
  console.log(`${name}="${value.trim().replace(/\r?\n/g, '\\n')}"`)
}
