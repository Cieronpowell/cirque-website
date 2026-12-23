// Only imports cronAuth: the Worker entry (custom-worker.ts) bundles this file on its own.
import { cronToken } from './cronAuth'

/** What runs every hour, in order. Each is a POST to the site that only the scheduled job may make. */
export const CRON_JOBS = [
  { name: 'Gallery job', path: '/api/cron/galleries' },
  { name: 'Backup job', path: '/api/cron/backup' },
]

type Env = { PAYLOAD_SECRET?: string; SITE_URL?: string }

/** Runs every hourly job. One that fails is logged and doesn't stop the rest. */
export async function runCronJobs(env: Env, send: (request: Request) => Response | Promise<Response>) {
  if (!env.PAYLOAD_SECRET) {
    console.warn('Hourly jobs skipped: PAYLOAD_SECRET is not set')
    return
  }
  const site = (env.SITE_URL || 'http://localhost').replace(/\/+$/, '')
  const authorization = `Cron ${await cronToken(env.PAYLOAD_SECRET)}`
  for (const { name, path } of CRON_JOBS) {
    try {
      const res = await send(new Request(`${site}${path}`, { method: 'POST', headers: { authorization } }))
      if (!res.ok) console.error(`${name} failed: ${res.status} ${await res.text()}`)
    } catch (err) {
      console.error(`${name} failed: ${err instanceof Error ? err.message : String(err)}`)
    }
  }
}
