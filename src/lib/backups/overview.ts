import { checkBackups } from './health'
import { PHOTO_PREFIX, PHOTOS_CHECKED_KEY } from './photos'
import { listAll, type BackupStores } from './stores'

const DAY_MS = 86_400_000
/** Days Cloudflare keeps each kind, set in scripts/cloudflare/backupRules.mjs. A test keeps the two in step. */
export const KEPT_DAYS = { daily: 90, monthly: 7 * 365 }

/** One saved copy of the database. `name` is what the restore asks for, such as 2027-01-31. */
export type DatabaseCopy = { name: string; made: string; bytes: number; keptUntil: string; asked: boolean }

export type BackupsOverview = {
  /** What is wrong, in words, or null when all is well. */
  problem: string | null
  daily: DatabaseCopy[]
  monthly: DatabaseCopy[]
  photos: { files: number; bytes: number; checked: string | null }
}

async function copiesIn(backups: R2Bucket, kind: keyof typeof KEPT_DAYS): Promise<DatabaseCopy[]> {
  const objects = await listAll(backups, { prefix: `${kind}/` })
  return objects
    .map((o) => {
      const name = o.key.slice(`${kind}/`.length).replace(/\.sql\.gz$/, '')
      return {
        name,
        made: o.uploaded.toISOString(),
        bytes: o.size,
        keptUntil: new Date(o.uploaded.getTime() + KEPT_DAYS[kind] * DAY_MS).toISOString(),
        asked: /^\d{4}-\d{2}-\d{2}-\d{4}$/.test(name),
      }
    })
    .sort((a, b) => b.made.localeCompare(a.made) || b.name.localeCompare(a.name))
}

/** Everything the Backups page shows. Reads names, sizes and dates only, never what is inside a copy. */
export async function backupsOverview({ backups }: Pick<BackupStores, 'backups'>, now: Date): Promise<BackupsOverview> {
  const [warning, daily, monthly, photos, checked] = await Promise.all([
    checkBackups(backups, now),
    copiesIn(backups, 'daily'),
    copiesIn(backups, 'monthly'),
    listAll(backups, { prefix: PHOTO_PREFIX }),
    backups.get(PHOTOS_CHECKED_KEY),
  ])
  return {
    problem: warning?.text ?? null,
    daily,
    monthly,
    photos: { files: photos.length, bytes: photos.reduce((sum, o) => sum + o.size, 0), checked: checked ? await checked.text() : null },
  }
}

/** A size the way a phone shows it: 640 KB, 3.2 MB, 1.4 GB. */
export function sizeLabel(bytes: number) {
  if (bytes < 1000) return `${bytes} bytes`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes / 1000
  let i = 0
  // 999.5 would round up to 1000 of the smaller unit.
  while (value >= 999.5 && i < units.length - 1) {
    value /= 1000
    i++
  }
  return `${value < 9.95 && i > 0 ? value.toFixed(1).replace(/\.0$/, '') : Math.round(value)} ${units[i]}`
}
