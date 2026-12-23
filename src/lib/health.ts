import type { Payload } from 'payload'

/** A database that takes longer than this is as good as down. */
export const HEALTH_TIMEOUT_MS = 8_000

/**
 * What an outside monitor asks every few minutes (docs/uptime.md): 200 when the site can start and
 * read its database, else 503. Says nothing about why, since anyone can open it.
 */
export async function healthCheck(start: () => Promise<Payload>, timeoutMs = HEALTH_TIMEOUT_MS): Promise<Response> {
  let timer: ReturnType<typeof setTimeout> | undefined
  let ok = true
  try {
    await Promise.race([
      start().then((payload) => payload.count({ collection: 'events', overrideAccess: true })),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`No answer in ${timeoutMs} ms`)), timeoutMs)
      }),
    ])
  } catch (err) {
    ok = false
    // Payload may be what failed, so its logger can't be relied on.
    console.error(`Health check failed: ${(err as Error)?.message ?? err}`)
  } finally {
    clearTimeout(timer)
  }
  return Response.json({ ok }, { status: ok ? 200 : 503, headers: { 'cache-control': 'no-store' } })
}
