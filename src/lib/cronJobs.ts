// Only imports cronAuth: the Worker entry (custom-worker.ts) bundles this file on its own.
import { cronToken } from './cronAuth'

/** What the hourly job runs. Alerts go last, so they cover problems the others just had. */
export const CRON_PATHS = ['/api/cron/galleries', '/api/cron/day-before', '/api/cron/photos', '/api/cron/waitlist', '/api/cron/backup', '/api/cron/alerts']

/** Runs each job in turn. One failing doesn't stop the next. */
export async function runCronJobs(
  env: { PAYLOAD_SECRET?: string; SITE_URL?: string },
  send: (request: Request) => Promise<Response>,
): Promise<void> {
  if (!env.PAYLOAD_SECRET) {
    console.warn('Hourly jobs skipped: PAYLOAD_SECRET is not set')
    return
  }
  const site = (env.SITE_URL || 'http://localhost').replace(/\/+$/, '')
  const authorization = `Cron ${await cronToken(env.PAYLOAD_SECRET)}`
  for (const path of CRON_PATHS) {
    try {
      const res = await send(new Request(`${site}${path}`, { method: 'POST', headers: { authorization } }))
      if (!res.ok) console.error(`${path} failed: ${res.status} ${await res.text()}`)
    } catch (err) {
      console.error(`${path} failed: ${(err as Error).message}`)
    }
  }
}
