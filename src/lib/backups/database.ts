import { dayIn } from '../ticketing/accounting'
import { dumpDatabase } from './dump'
import { listAll, type BackupStores } from './stores'

const TZ = 'America/Vancouver'
/** Backups wait until the night is over, so they hold all of its sales and check-ins. */
export const BACKUP_HOUR = 4

export const dailyKey = (day: string) => `daily/${day}.sql.gz`
/** A copy someone asked for, named by the minute, beside the nightly ones and kept as long. */
export const askedKey = (now: Date) => `daily/${dayIn(now, TZ)}-${timeIn(now)}.sql.gz`
export const monthlyKey = (day: string) => `monthly/${day.slice(0, 7)}.sql.gz`

const hourIn = (now: Date) =>
  Number(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, hour: 'numeric', hourCycle: 'h23' }).format(now))

const timeIn = (now: Date) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now).replace(':', '')

async function gzip(text: string) {
  return new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()
}

const NIGHTLY = /^daily\/\d{4}-\d{2}-\d{2}\.sql\.gz$/

export type NewestBackup = { day: string; bytes: number }

/**
 * The newest nightly backup's day (YYYY-MM-DD) and size before zipping, or null if there isn't one.
 * Copies someone asked for don't count, or they would hide that the nights are failing.
 */
export async function newestDaily(backups: R2Bucket): Promise<NewestBackup | null> {
  const objects = await listAll(backups, { prefix: 'daily/', include: ['customMetadata'] })
  const last = objects.filter((o) => NIGHTLY.test(o.key)).sort((a, b) => a.key.localeCompare(b.key)).at(-1)
  return last
    ? { day: last.key.slice('daily/'.length, 'daily/YYYY-MM-DD'.length), bytes: Number(last.customMetadata?.bytes ?? 0) }
    : null
}

async function makeCopy(db: D1Database, now: Date) {
  const { sql } = await dumpDatabase(db, now)
  return {
    body: await gzip(sql),
    options: {
      httpMetadata: { contentType: 'application/gzip' },
      customMetadata: { bytes: String(new TextEncoder().encode(sql).length) },
    },
  }
}

/**
 * Saves today's copy of the database, unless it is there already or it is too early. Called every
 * hour, so a night that fails is tried again an hour later. Returns the new backup's name, or null.
 */
export async function backUpDatabase({ db, backups }: Pick<BackupStores, 'db' | 'backups'>, now = new Date()): Promise<string | null> {
  const day = dayIn(now, TZ)
  // By name: a copy someone asked for earlier today doesn't stand in for the night's.
  if (await backups.head(dailyKey(day))) return null
  // The very first backup doesn't wait for the night.
  if (hourIn(now) < BACKUP_HOUR && (await newestDaily(backups))) return null

  const { body, options } = await makeCopy(db, now)
  // The month's copy goes first: once the day's is there, this doesn't run again until tomorrow.
  if (!(await backups.head(monthlyKey(day)))) await backups.put(monthlyKey(day), body, options)
  await backups.put(dailyKey(day), body, options)
  return dailyKey(day)
}

/** Saves a copy right now, because someone asked. Twice in one minute is one copy: saved ones are locked. */
export async function backUpDatabaseNow({ db, backups }: Pick<BackupStores, 'db' | 'backups'>, now = new Date()): Promise<string> {
  const key = askedKey(now)
  if (await backups.head(key)) return key
  const { body, options } = await makeCopy(db, now)
  await backups.put(key, body, options)
  return key
}
