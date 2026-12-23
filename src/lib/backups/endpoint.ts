import type { Endpoint } from 'payload'

import { isCronRequest } from '../cronAuth'
import { isFeatureOn } from '../featureFlags'
import { backUpDatabase } from './database'
import { backUpPhotos } from './photos'
import { backupStores } from './stores'

export const backupEndpoints: Endpoint[] = [
  {
    // Called hourly by the Worker's scheduled job (src/lib/cronJobs.ts), never by people.
    path: '/cron/backup',
    method: 'post',
    handler: async (req) => {
      if (!(await isCronRequest(req.headers.get('authorization'), process.env.PAYLOAD_SECRET))) {
        return Response.json({ ok: false }, { status: 401 })
      }
      if (!(await isFeatureOn(req.payload, 'backups'))) return Response.json({ ok: true, off: true })

      const stores = backupStores(req.payload)
      // Separately, so trouble with one never stops the other.
      const [database, photos] = await Promise.allSettled([backUpDatabase(stores), backUpPhotos(stores)])
      if (database.status === 'rejected') req.payload.logger.error({ err: database.reason }, 'Database backup failed')
      if (photos.status === 'rejected') req.payload.logger.error({ err: photos.reason }, 'Photo backup failed')
      const ok = database.status === 'fulfilled' && photos.status === 'fulfilled'
      return Response.json(
        {
          ok,
          database: database.status === 'fulfilled' ? database.value : 'failed',
          photos: photos.status === 'fulfilled' ? photos.value : 'failed',
        },
        { status: ok ? 200 : 500 },
      )
    },
  },
]
