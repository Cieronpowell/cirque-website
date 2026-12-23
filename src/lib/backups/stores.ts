import type { Payload } from 'payload'

/** What is backed up (the database and the photo bucket) and the private bucket the copies go in. */
export type BackupStores = { db: D1Database; photos: R2Bucket; backups: R2Bucket }

/** The stores set in payload.config.ts, so the job, the Home screen and the tests all use the same ones. */
export const backupStores = (payload: Payload): BackupStores =>
  (payload.config.custom as { backupStores: () => BackupStores }).backupStores()
