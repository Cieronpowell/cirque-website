import type { Endpoint } from 'payload'

import { raiseAlert } from './alerts'
import { isCronRequest } from './cronAuth'
import { createGalleriesForEndedEvents } from './galleries'

export const CRON_GALLERIES_PATH = '/cron/galleries'

export const galleryEndpoints: Endpoint[] = [
  {
    // Called hourly by the Worker's scheduled job (src/lib/cronJobs.ts), never by people.
    path: CRON_GALLERIES_PATH,
    method: 'post',
    handler: async (req) => {
      if (!(await isCronRequest(req.headers.get('authorization'), process.env.PAYLOAD_SECRET))) {
        return Response.json({ ok: false }, { status: 401 })
      }
      try {
        const created = await createGalleriesForEndedEvents(req.payload)
        if (created.length) req.payload.logger.info({ events: created }, 'Created galleries for ended events')
        return Response.json({ ok: true, created })
      } catch (err) {
        req.payload.logger.error({ err }, 'Gallery job failed')
        await raiseAlert(req.payload, {
          kind: 'job',
          key: 'gallery-job',
          title: 'The hourly photo gallery job failed',
          detail: 'It makes a gallery for each event that has ended. It tries again every hour.',
          err,
        })
        return Response.json({ ok: false }, { status: 500 })
      }
    },
  },
]
