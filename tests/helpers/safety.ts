/**
 * Throws unless tests are pointed at the local-only "test" copy of D1 (CLOUDFLARE_ENV=test, as CI
 * sets). Call it before anything that deletes data it didn't create, such as every user.
 */
export function assertSafeToWipeUsers(env: Record<string, string | undefined> = process.env): void {
  if (env.CLOUDFLARE_ENV !== 'test' || env.NODE_ENV === 'production') {
    throw new Error(
      'This test deletes every user. Run it with CLOUDFLARE_ENV=test (the local test database) only.',
    )
  }
}
