import type { Endpoint } from 'payload'

import { isCronRequest } from './cronAuth'
import { createGalleriesForEndedEvents } from './galleries'

export const CRON_GALLERIES_PATH = '/cron/galleries'

export const galleryEndpoints: Endpoint[] = [
  {
    // Called hourly by the Worker's scheduled job (custom-worker.ts), never by people.
    path: CRON_GALLERIES_PATH,
    method: 'post',
    handler: async (req) => {
      if (!(await isCronRequest(req.headers.get('authorization'), process.env.PAYLOAD_SECRET))) {
        return Response.json({ ok: false }, { status: 401 })
      }
      const created = await createGalleriesForEndedEvents(req.payload)
      if (created.length) req.payload.logger.info({ events: created }, 'Created galleries for ended events')
      return Response.json({ ok: true, created })
    },
  },
]
