import type { Endpoint, Payload } from 'payload'

import { clearAlert, raiseAlert } from '../alerts'
import { isCronRequest } from '../cronAuth'
import { isFeatureOn } from '../featureFlags'
import { isSuperAdmin } from '../ticketing/access'
import { backUpDatabase, backUpDatabaseNow } from './database'
import { backUpPhotos } from './photos'
import { backupStores } from './stores'

/** Backs up the database, the way it is asked to, and the photos: separately, so trouble with one never stops the other. */
async function runBackups(payload: Payload, database: typeof backUpDatabase) {
  const stores = backupStores(payload)
  const [databaseResult, photosResult] = await Promise.allSettled([database(stores), backUpPhotos(stores)])
  const results = [
    { name: 'database', key: 'database-backup', result: databaseResult },
    { name: 'photo', key: 'photo-backup', result: photosResult },
  ]
  for (const { name, result } of results) {
    if (result.status === 'rejected') payload.logger.error({ err: result.reason }, `The ${name} backup failed`)
  }
  const ok = results.every(({ result }) => result.status === 'fulfilled')
  const response = Response.json(
    {
      ok,
      database: databaseResult.status === 'fulfilled' ? databaseResult.value : 'failed',
      photos: photosResult.status === 'fulfilled' ? photosResult.value : 'failed',
    },
    { status: ok ? 200 : 500 },
  )
  return { results, response }
}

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

      const { results, response } = await runBackups(req.payload, backUpDatabase)
      for (const { name, key, result } of results) {
        if (result.status === 'fulfilled') {
          await clearAlert(req.payload, key)
          continue
        }
        await raiseAlert(req.payload, {
          kind: 'job',
          key,
          title: `The ${name} backup failed`,
          detail: 'It tries again every hour, and this closes itself once a backup works. If it keeps failing, see docs/backups.md in the code.',
          err: result.reason,
        })
      }
      return response
    },
  },
  {
    // "Back up now" on the Backups page (src/components/admin/BackUpNow.tsx).
    path: '/backups/now',
    method: 'post',
    handler: async (req) => {
      if (!req.user) return Response.json({ ok: false, error: 'Please log in.' }, { status: 401 })
      if (!isSuperAdmin(req.user)) return Response.json({ ok: false, error: 'Super admins only.' }, { status: 403 })
      if (!(await isFeatureOn(req.payload, 'backups'))) {
        return Response.json({ ok: false, error: 'Automatic backups are switched off.' }, { status: 403 })
      }
      // No alerts either way: the page says if it failed, and a copy made by hand doesn't mean the nights work again.
      return (await runBackups(req.payload, backUpDatabaseNow)).response
    },
  },
]
