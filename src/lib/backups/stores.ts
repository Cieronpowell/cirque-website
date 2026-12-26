import type { Payload } from 'payload'

/** What is backed up (the database and the photo bucket) and the private bucket the copies go in. */
export type BackupStores = { db: D1Database; photos: R2Bucket; backups: R2Bucket }

/** The stores set in payload.config.ts, so the job, the Home screen and the tests all use the same ones. */
export const backupStores = (payload: Payload): BackupStores =>
  (payload.config.custom as { backupStores: () => BackupStores }).backupStores()

/** Everything in a bucket, or under a prefix: R2 answers a page at a time. */
export async function listAll(bucket: R2Bucket, options: R2ListOptions = {}) {
  const found: R2Object[] = []
  let cursor: string | undefined
  do {
    const page = await bucket.list({ ...options, cursor })
    found.push(...page.objects)
    cursor = page.truncated ? page.cursor : undefined
  } while (cursor)
  return found
}
