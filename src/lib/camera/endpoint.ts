import type { Endpoint } from 'payload'

import { raiseAlert } from '../alerts'
import { isCronRequest } from '../cronAuth'
import { deleteOldShots, emailReadyPhotos } from './job'

export const cameraEndpoints: Endpoint[] = [
  {
    // Called hourly by the Worker's scheduled job (src/lib/cronJobs.ts), never by people.
    path: '/cron/photos',
    method: 'post',
    handler: async (req) => {
      if (!(await isCronRequest(req.headers.get('authorization'), process.env.PAYLOAD_SECRET))) {
        return Response.json({ ok: false }, { status: 401 })
      }
      const [emails, deletes] = [await settle(emailReadyPhotos(req.payload)), await settle(deleteOldShots(req.payload))]
      const err = emails.err ?? deletes.err
      if (!err) return Response.json({ ok: true, emailed: emails.value, deleted: deletes.value })
      req.payload.logger.error({ err }, 'Night camera job failed')
      await raiseAlert(req.payload, {
        kind: 'job',
        key: 'photos-job',
        title: 'The hourly night camera job failed',
        detail: 'It emails fans when their photos are ready, and deletes old ones. It tries again every hour.',
        err,
      })
      return Response.json({ ok: false }, { status: 500 })
    },
  },
]

/** So a problem with the emails doesn't stop the deleting. */
const settle = (work: Promise<number>): Promise<{ value?: number; err?: unknown }> => work.then((value) => ({ value }), (err) => ({ err }))
