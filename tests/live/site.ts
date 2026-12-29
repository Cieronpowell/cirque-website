import type { Page } from '@playwright/test'

export const DEV_SITE = 'https://dev.cirquewhis.com'

/** Lets the tests past Cloudflare Access on the dev site. The live site has no such login. */
export function accessHeaders(env: Record<string, string | undefined> = process.env): Record<string, string> {
  const { CF_ACCESS_CLIENT_ID: id, CF_ACCESS_CLIENT_SECRET: secret } = env
  return id && secret ? { 'CF-Access-Client-Id': id, 'CF-Access-Client-Secret': secret } : {}
}

/** Sends the key with every request to the site itself, and never to anyone else, such as Square. */
export async function throughAccess(page: Page, site: string) {
  await page.route(
    (url) => url.origin === new URL(site).origin,
    (route) => route.continue({ headers: { ...route.request().headers(), ...accessHeaders() } }),
  )
}
