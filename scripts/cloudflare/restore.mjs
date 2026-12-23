#!/usr/bin/env node
/**
 * Puts a site's database back to a backup. Replaces everything in it. See docs/backups.md.
 * Run by .github/workflows/restore.yml. The repository's run logs are public, so nothing read from a
 * backup is ever printed, and neither is Wrangler's own output.
 *
 * Usage: CLOUDFLARE_ENV=dev BACKUP=2027-01-31 node scripts/cloudflare/restore.mjs   (empty = production)
 * Run prepare.mjs first, so wrangler.jsonc points at the real database.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { gunzipSync } from 'node:zlib'

import { resourcesFor } from './config.mjs'
import { backupInfo, backupKey, countQueries, restoreSql, safeError } from './restorePlan.mjs'

const env = process.env.CLOUDFLARE_ENV || ''
// Tests restore into a local copy in this folder instead of Cloudflare.
const localDir = process.env.RESTORE_LOCAL_DIR
const where = localDir ? ['--local', '--persist-to', localDir] : ['--remote']

function wrangler(what, ...args) {
  try {
    return execFileSync('pnpm', ['exec', 'wrangler', ...args, `--env=${env}`], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 256 * 1024 * 1024,
      env: { ...process.env, FORCE_COLOR: '0' },
    })
  } catch (err) {
    throw new Error(`${what} failed (${safeError(`${err.stdout ?? ''}${err.stderr ?? ''}`)}).`)
  }
}
const query = (what, sql) => JSON.parse(wrangler(what, 'd1', 'execute', 'D1', ...where, '--json', '--command', sql))[0].results

const dir = mkdtempSync(path.join(tmpdir(), 'cirque-restore-'))
try {
  const { database, backupBucket } = resourcesFor(readFileSync('wrangler.jsonc', 'utf8'), env)
  const key = backupKey(process.env.BACKUP ?? '')
  console.log(`Restoring ${database} from ${backupBucket}/${key}`)

  const zipped = path.join(dir, 'backup.sql.gz')
  wrangler('Fetching the backup', 'r2', 'object', 'get', `${backupBucket}/${key}`, '--file', zipped, ...where)
  const backup = gunzipSync(readFileSync(zipped)).toString('utf8')
  const info = backupInfo(backup)
  const tables = Object.keys(info.tables)
  console.log(`The backup was made at ${info.made} and holds ${tables.length} tables.`)

  const existing = query(
    'Reading the current tables',
    "SELECT type, name, sql FROM sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\'",
  )
  if (!localDir) {
    const { bookmark } = JSON.parse(wrangler('Noting the way back', 'd1', 'time-travel', 'info', 'D1', '--json'))
    console.log(`To undo this restore: npx wrangler d1 time-travel restore ${database} --bookmark=${bookmark}`)
  }

  const file = path.join(dir, 'restore.sql')
  writeFileSync(file, restoreSql(backup, existing), { mode: 0o600 })
  wrangler('Loading the backup', 'd1', 'execute', 'D1', ...where, '--yes', '--file', file)

  const counts = Object.assign({}, ...countQueries(tables).flatMap((sql) => query('Checking the result', sql)))
  const wrong = tables.filter((t) => counts[t] !== info.tables[t])
  if (wrong.length) throw new Error(`These tables don't match the backup: ${wrong.join(', ')}. Undo with the command above.`)
  console.log(`Done. All ${tables.length} tables match the backup.`)
} catch (err) {
  // Only our own messages reach here, or a file error; never the backup's contents.
  console.error(err instanceof Error ? err.message : 'The restore failed.')
  process.exitCode = 1
} finally {
  rmSync(dir, { recursive: true, force: true })
}
