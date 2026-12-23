#!/usr/bin/env node
/**
 * Makes sure the D1 database and R2 buckets for an environment exist, then writes the database id
 * into wrangler.jsonc. Safe to run on every deploy, and locally after `wrangler login` so that
 * local commands (seed, time travel) reach the real database.
 *
 * Usage: CLOUDFLARE_ENV=dev node scripts/cloudflare/prepare.mjs   (empty CLOUDFLARE_ENV = production)
 */
import { execFileSync } from 'node:child_process'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { LIFECYCLE_RULES, LOCK_RULES } from './backupRules.mjs'
import { isMissingBucketError, patchDatabaseId, resourcesFor } from './config.mjs'

const env = process.env.CLOUDFLARE_ENV || ''
const configPath = 'wrangler.jsonc'
// Databases and buckets live near Whistler (western North America).
const LOCATION = 'wnam'
// Backups live on the other side of the continent, away from the originals.
const BACKUP_LOCATION = 'enam'

const wrangler = (...args) =>
  execFileSync('pnpm', ['exec', 'wrangler', ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, FORCE_COLOR: '0' },
  })

const { database, bucket, backupBucket } = resourcesFor(readFileSync(configPath, 'utf8'), env)
console.log(`Environment: ${env || 'production'}  database: ${database}  bucket: ${bucket}  backups: ${backupBucket}`)

const findDb = () => JSON.parse(wrangler('d1', 'list', '--json')).find((d) => d.name === database)
let db = findDb()
if (!db) {
  console.log(`Creating D1 database ${database}`)
  wrangler('d1', 'create', database, '--location', LOCATION, '--update-config=false')
  db = findDb()
}
if (!db?.uuid) throw new Error(`Could not find or create D1 database ${database}`)

function ensureBucket(name, location) {
  try {
    wrangler('r2', 'bucket', 'info', name)
  } catch (err) {
    const output = `${err.stdout ?? ''}${err.stderr ?? ''}`
    if (!isMissingBucketError(output)) throw err
    console.log(`Creating R2 bucket ${name}`)
    wrangler('r2', 'bucket', 'create', name, '--location', location)
  }
}
ensureBucket(bucket, LOCATION)
ensureBucket(backupBucket, BACKUP_LOCATION)

// How long backups are kept, and for how long nothing can delete them. Set on every deploy.
const rulesFile = path.join(tmpdir(), `backup-rules-${process.pid}.json`)
try {
  for (const [kind, rules] of [['lifecycle', LIFECYCLE_RULES], ['lock', LOCK_RULES]]) {
    writeFileSync(rulesFile, JSON.stringify({ rules }))
    try {
      wrangler('r2', 'bucket', kind, 'set', backupBucket, '--file', rulesFile, '--force')
      console.log(`Set the ${kind} rules on ${backupBucket}`)
    } catch (err) {
      // Backups still work without these, so never let them stop a deploy or an urgent restore.
      const reason = `${err.stdout ?? ''}${err.stderr ?? ''}`.match(/\[code: \d+\]/)?.[0] ?? 'no error code'
      console.log(`::warning title=Backup rules::The ${kind} rules on ${backupBucket} were not set (${reason}). See docs/backups.md.`)
    }
  }
} finally {
  rmSync(rulesFile, { force: true })
}

writeFileSync(configPath, patchDatabaseId(readFileSync(configPath, 'utf8'), database, db.uuid))
console.log(`wrangler.jsonc now points ${database} at ${db.uuid}`)
