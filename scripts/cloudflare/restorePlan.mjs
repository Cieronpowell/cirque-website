// Pure helpers for restore.mjs, kept separate so they can be unit tested.

const id = (name) => `"${name.replaceAll('"', '""')}"`

/** Where a backup is kept: a date for a nightly one, a date and time for one someone asked for, a month for a monthly one. */
export function backupKey(name) {
  if (/^\d{4}-\d{2}-\d{2}(-\d{4})?$/.test(name)) return `daily/${name}.sql.gz`
  if (/^\d{4}-\d{2}$/.test(name)) return `monthly/${name}.sql.gz`
  throw new Error('The backup must be a date like 2027-01-31, a date and time like 2027-01-31-1645, or a month like 2027-01.')
}

/** Reads what a backup holds from its first line (written by src/lib/backups/dump.ts). */
export function backupInfo(sql) {
  const first = sql.slice(0, sql.indexOf('\n'))
  try {
    const info = JSON.parse(first.replace(/^-- /, ''))
    if (info.made && Object.keys(info.tables).length) return info
  } catch {
    // Falls through: the line itself is never shown.
  }
  throw new Error('This file is not a backup made by the site.')
}

/** Drops every view and table there now (triggers and indexes go with their tables), tables that point at others first, so nothing is left half linked. */
export function dropStatements(existing) {
  const left = new Map(existing.filter((t) => t.type !== 'view').map((t) => [t.name, t.sql]))
  const pointsAt = (sql, name) => new RegExp(`REFERENCES\\s+["\`[]?${name.replace(/[^\w]/g, '\\$&')}["\`\\]\\s(]`, 'i').test(sql)
  const out = existing.filter((t) => t.type === 'view').map((v) => `DROP VIEW ${id(v.name)};`)
  while (left.size) {
    const names = [...left.keys()]
    // Tables nothing else still points at. If they all point at each other, take them as they come.
    const free = names.filter((n) => !names.some((m) => m !== n && pointsAt(left.get(m), n)))
    for (const name of free.length ? free : names) {
      out.push(`DROP TABLE ${id(name)};`)
      left.delete(name)
    }
  }
  return out
}

/** The whole restore as one file, which D1 applies completely or not at all. */
export const restoreSql = (backup, existing) =>
  ['PRAGMA defer_foreign_keys=TRUE;', ...dropStatements(existing), backup].join('\n')

/** Queries that count every table's rows, a few tables at a time (D1 allows 100 columns). */
export function countQueries(tables, size = 50) {
  const out = []
  for (let i = 0; i < tables.length; i += size) {
    out.push(`SELECT ${tables.slice(i, i + size).map((t) => `(SELECT count(*) FROM ${id(t)}) AS ${id(t)}`).join(', ')}`)
  }
  return out
}

/** Only the error codes from Wrangler's output: the rest can quote customer data, and run logs are public. */
export function safeError(output) {
  const codes = String(output).match(/SQLITE_[A-Z_]+|\[?code: \d+\]?/g) ?? []
  return [...new Set(codes)].join(', ') || 'no error code given'
}
