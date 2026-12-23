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

export type NewestBackup = { day: string; bytes: number }

/** The newest nightly backup's day (YYYY-MM-DD) and size before zipping, or null if there isn't one. */
export async function newestDaily(backups: R2Bucket): Promise<NewestBackup | null> {
  // Cloudflare deletes these after 90 days (scripts/cloudflare/backupRules.mjs), so one page holds them all.
  const { objects } = await backups.list({ prefix: 'daily/', include: ['customMetadata'] })
  const last = objects.sort((a, b) => a.key.localeCompare(b.key)).at(-1)
  return last
    ? { day: last.key.slice('daily/'.length, 'daily/YYYY-MM-DD'.length), bytes: Number(last.customMetadata?.bytes ?? 0) }
    : null
}

/**
 * Saves today's copy of the database, unless it is there already or it is too early. Called every
 * hour, so a night that fails is tried again an hour later. Returns the new backup's name, or null.
 */
export async function backUpDatabase({ db, backups }: Pick<BackupStores, 'db' | 'backups'>, now = new Date()): Promise<string | null> {
  const day = dayIn(now, TZ)
  const newest = await newestDaily(backups)
  if (newest?.day === day) return null
  // The very first backup doesn't wait for the night.
  if (newest && hourIn(now) < BACKUP_HOUR) return null

  const { sql } = await dumpDatabase(db, now)
  const body = await gzip(sql)
  const options = {
    httpMetadata: { contentType: 'application/gzip' },
    customMetadata: { bytes: String(new TextEncoder().encode(sql).length) },
  }
  // The month's copy goes first: once the day's is there, this doesn't run again until tomorrow.
  if (!(await backups.head(monthlyKey(day)))) await backups.put(monthlyKey(day), body, options)
  await backups.put(dailyKey(day), body, options)
  return dailyKey(day)
}
