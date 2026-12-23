// Rules on the backup bucket, set on every deploy by prepare.mjs. Explained in docs/backups.md.

const DAY = 86_400

const expire = (id, prefix, days) => ({
  id,
  enabled: true,
  conditions: { prefix },
  deleteObjectsTransition: { condition: { type: 'Age', maxAge: days * DAY } },
})

/** Nightly copies go after 90 days. Monthly ones stay 7 years, as tax records must be kept for 6. */
export const LIFECYCLE_RULES = [expire('daily-90-days', 'daily/', 90), expire('monthly-7-years', 'monthly/', 7 * 365)]

const lock = (id, prefix, days) => ({ id, enabled: true, prefix, condition: { type: 'Age', maxAgeSeconds: days * DAY } })

/** While locked, a backup can't be deleted or changed by anyone, the site included. */
export const LOCK_RULES = [lock('daily-lock-30-days', 'daily/', 30), lock('monthly-lock-1-year', 'monthly/', 365)]
