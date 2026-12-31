import type { Endpoint } from 'payload'

import { raiseAlert } from '../alerts'
import { isCronRequest } from '../cronAuth'
import { sendDayBeforeEmails } from './dayBefore'
import { ticketingDeps } from './deps'
import { standInUrl } from './env'

/** Lets the e2e tests say what time it is. Ignored on any real site, where standInUrl is always null. */
function testClock(headers: Headers) {
  const now = standInUrl() && headers.get('x-test-now')
  return now ? { now: () => new Date(now) } : {}
}

export const dayBeforeEndpoints: Endpoint[] = [
  {
    // Called hourly by the Worker's scheduled job (src/lib/cronJobs.ts), never by people.
    path: '/cron/day-before',
    method: 'post',
    handler: async (req) => {
      if (!(await isCronRequest(req.headers.get('authorization'), process.env.PAYLOAD_SECRET))) {
        return Response.json({ ok: false }, { status: 401 })
      }
      try {
        const result = await sendDayBeforeEmails({ ...ticketingDeps(req.payload), ...testClock(req.headers) })
        return Response.json({ ok: true, ...result })
      } catch (err) {
        req.payload.logger.error({ err }, 'Day-before email job failed')
        await raiseAlert(req.payload, {
          kind: 'job',
          key: 'day-before-job',
          title: 'The hourly day-before email job failed',
          detail: "It emails tomorrow's guests their door time, venue and tickets. It tries again every hour until 9 PM.",
          err,
        })
        return Response.json({ ok: false }, { status: 500 })
      }
    },
  },
]
