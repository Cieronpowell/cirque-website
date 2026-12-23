import { dayIn } from '../ticketing/accounting'
import { dumpDatabase } from './dump'
import type { BackupStores } from './stores'

const TZ = 'America/Vancouver'
/** Backups wait until the night is over, so they hold all of its sales and check-ins. */
export const BACKUP_HOUR = 4

export const dailyKey = (day: string) => `daily/${day}.sql.gz`
export const monthlyKey = (day: string) => `monthly/${day.slice(0, 7)}.sql.gz`

const hourIn = (now: Date) =>
  Number(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, hour: 'numeric', hourCycle: 'h23' }).format(now))

async function gzip(text: string) {
  return new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()
}

/** The day (YYYY-MM-DD) of the newest nightly backup, or null if there isn't one. */
export async function newestDaily(backups: R2Bucket): Promise<string | null> {
  // Cloudflare deletes these after 90 days (scripts/cloudflare/backupRules.mjs), so one page holds them all.
  const { objects } = await backups.list({ prefix: 'daily/' })
  const days = objects.map((o) => o.key.slice('daily/'.length, 'daily/YYYY-MM-DD'.length)).sort()
  return days.at(-1) ?? null
}

/**
 * Saves today's copy of the database, unless it is there already or it is too early. Called every
 * hour, so a night that fails is tried again an hour later. Returns the new backup's name, or null.
 */
export async function backUpDatabase({ db, backups }: Pick<BackupStores, 'db' | 'backups'>, now = new Date()): Promise<string | null> {
  const day = dayIn(now, TZ)
  const newest = await newestDaily(backups)
  if (newest === day) return null
  // The very first backup doesn't wait for the night.
  if (newest && hourIn(now) < BACKUP_HOUR) return null

  const { sql } = await dumpDatabase(db, now)
  const body = await gzip(sql)
  const httpMetadata = { contentType: 'application/gzip' }
  // The month's copy goes first: once the day's is there, this doesn't run again until tomorrow.
  if (!(await backups.head(monthlyKey(day)))) await backups.put(monthlyKey(day), body, { httpMetadata })
  await backups.put(dailyKey(day), body, { httpMetadata })
  return dailyKey(day)
}
