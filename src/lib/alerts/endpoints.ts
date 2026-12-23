import type { Endpoint } from 'payload'

import { isCronRequest } from '../cronAuth'
import { isFeatureOn } from '../featureFlags'
import { sendWaitingAlerts } from './index'
import { findMissedEmails } from './missedEmails'

export const alertEndpoints: Endpoint[] = [
  {
    // Called hourly by the Worker's scheduled job (src/lib/cronJobs.ts), never by people.
    path: '/cron/alerts',
    method: 'post',
    handler: async (req) => {
      if (!(await isCronRequest(req.headers.get('authorization'), process.env.PAYLOAD_SECRET))) {
        return Response.json({ ok: false }, { status: 401 })
      }
      if (!(await isFeatureOn(req.payload, 'problemAlerts'))) return Response.json({ ok: true, emailed: 0 })
      await findMissedEmails(req.payload)
      return Response.json({ ok: true, emailed: await sendWaitingAlerts(req.payload) })
    },
  },
]
