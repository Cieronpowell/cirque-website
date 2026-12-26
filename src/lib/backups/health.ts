import { daysUntil, type NeedsItem } from '../admin/home'
import { newestDaily, type NewestBackup } from './database'
import { PHOTOS_CHECKED_KEY } from './photos'

export const BACKUP_HELP = 'https://github.com/cieronpowell/cirque-website/blob/develop/docs/backups.md#if-home-says-a-backup-was-missed'

/** A Worker has 128 MB of memory and holds a backup several times over, so say so long before it runs out. */
export const BIG_BACKUP_BYTES = 15_000_000

/** The "Needs you" line when backups have stopped, or null while all is well. */
export function backupWarning(newest: NewestBackup | null, photosChecked: string | null, now: Date): NeedsItem | null {
  const item = (text: string): NeedsItem => ({ kind: 'Backups', text, href: BACKUP_HELP, action: 'What to do' })
  if (!newest) return item('No nightly backup has been made yet. The first one should run within the hour.')
  // Noon in Whistler, whatever the season, so the day never slips. Yesterday's copy is fine until tonight's.
  const age = -daysUntil(`${newest.day}T20:00:00Z`, now)
  if (age > 1) return item(`The nightly backup hasn't worked for ${age} days.`)
  if (!photosChecked) return item('Not every photo has been copied yet. The first time can take a few hours.')
  const photoAge = -daysUntil(photosChecked, now)
  if (photoAge > 1) return item(`New photos haven't been backed up for ${photoAge} days.`)
  if (newest.bytes > BIG_BACKUP_BYTES) return item('Backups still work, but the database is getting big for them. Ask a developer to look.')
  return null
}

/** Checks the backup bucket. If it can't be read, that is worth a warning too, and Home still opens. */
export async function checkBackups(backups: R2Bucket, now: Date): Promise<NeedsItem | null> {
  try {
    const [newest, checked] = await Promise.all([newestDaily(backups), backups.get(PHOTOS_CHECKED_KEY)])
    return backupWarning(newest, checked ? await checked.text() : null, now)
  } catch {
    return { kind: 'Backups', text: "The backups couldn't be checked.", href: BACKUP_HELP, action: 'What to do' }
  }
}
