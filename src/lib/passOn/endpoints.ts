import type { Endpoint } from 'payload'

import { isCronRequest } from '../cronAuth'
import { ticketingDeps } from '../ticketing/deps'
import { waitlistHourly } from './waitlist'

export const passOnEndpoints: Endpoint[] = [
  {
    // Called hourly by the Worker's scheduled job (src/lib/cronJobs.ts), never by people.
    path: '/cron/waitlist',
    method: 'post',
    handler: async (req) => {
      if (!(await isCronRequest(req.headers.get('authorization'), process.env.PAYLOAD_SECRET))) {
        return Response.json({ ok: false }, { status: 401 })
      }
      await waitlistHourly(ticketingDeps(req.payload))
      return Response.json({ ok: true })
    },
  },
]
