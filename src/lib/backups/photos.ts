import type { BackupStores } from './stores'

const PREFIX = 'photos/'
export const PHOTOS_CHECKED_KEY = 'status/photos-checked'

/** Copies per run, well inside a Worker's limits. A big library finishes over the next few hours. */
export const MAX_COPIES = 300
const AT_ONCE = 5

async function listAll(bucket: R2Bucket, options: R2ListOptions = {}) {
  const found: R2Object[] = []
  let cursor: string | undefined
  do {
    const page = await bucket.list({ ...options, cursor })
    found.push(...page.objects)
    cursor = page.truncated ? page.cursor : undefined
  } while (cursor)
  return found
}

/** Every file the photo library says should exist: each photo and its smaller copies. */
async function expectedFiles(db: D1Database): Promise<Set<string>> {
  const { results } = await db
    .prepare('SELECT filename, sizes_small_filename, sizes_medium_filename, sizes_large_filename FROM media')
    .all<Record<string, string | null>>()
  return new Set(results.flatMap((r) => Object.values(r)).filter((f): f is string => Boolean(f)))
}

const stillListed = async (db: D1Database, key: string) =>
  (await db
    .prepare('SELECT 1 FROM media WHERE ?1 IN (filename, sizes_small_filename, sizes_medium_filename, sizes_large_filename)')
    .bind(key)
    .first()) !== null

async function copy(from: R2Bucket, fromKey: string, to: R2Bucket, toKey: string) {
  const file = await from.get(fromKey)
  if (!file) return // Deleted since it was listed.
  await to.put(toKey, file.body, { httpMetadata: file.httpMetadata, customMetadata: { sourceEtag: file.etag } })
}

export type PhotoResult = { saved: number; putBack: number; left: number }

/**
 * Keeps a second copy of every photo, and puts back any the library lists but the site has lost.
 * A photo deleted in the admin has gone from the library too, so it stays deleted on the site, and
 * its copy is kept.
 */
export async function backUpPhotos({ db, photos, backups }: BackupStores, now = new Date(), max = MAX_COPIES): Promise<PhotoResult> {
  // The library first: a photo added while this runs is then never mistaken for a lost one.
  const expected = await expectedFiles(db)
  const [live, copies] = await Promise.all([listAll(photos), listAll(backups, { prefix: PREFIX, include: ['customMetadata'] })])
  const liveKeys = new Set(live.map((o) => o.key))
  const copiedEtag = new Map(copies.map((o) => [o.key.slice(PREFIX.length), o.customMetadata?.sourceEtag]))

  const toSave = live.filter((o) => copiedEtag.get(o.key) !== o.etag).map((o) => o.key)
  const toPutBack = [...expected].filter((key) => !liveKeys.has(key) && copiedEtag.has(key))
  const jobs = [
    ...toPutBack.map((key) => async () => {
      // Asked again just before: someone may have deleted it from the library since this run began.
      if (await stillListed(db, key)) await copy(backups, PREFIX + key, photos, key)
    }),
    ...toSave.map((key) => () => copy(photos, key, backups, PREFIX + key)),
  ]
  const batch = jobs.slice(0, max)
  for (let i = 0; i < batch.length; i += AT_ONCE) await Promise.all(batch.slice(i, i + AT_ONCE).map((job) => job()))

  const putBack = Math.min(toPutBack.length, max)
  const left = jobs.length - batch.length
  if (!left) await backups.put(PHOTOS_CHECKED_KEY, now.toISOString())
  return { saved: batch.length - putBack, putBack, left }
}
