// No imports: the Worker entry (custom-worker.ts) bundles this file on its own.

/** The token the scheduled job sends, derived from PAYLOAD_SECRET so there's no extra secret to manage. */
export async function cronToken(secret: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`cirque-cron:${secret}`))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** True when an Authorization header carries the scheduled job's token. */
export async function isCronRequest(authorization: string | null | undefined, secret: string | undefined) {
  if (!secret || !authorization?.startsWith('Cron ')) return false
  const expected = await cronToken(secret)
  const given = authorization.slice(5)
  if (given.length !== expected.length) return false
  let diff = 0
  for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i)
  return diff === 0
}
