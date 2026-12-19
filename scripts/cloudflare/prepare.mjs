#!/usr/bin/env node
/**
 * Makes sure the D1 database and R2 bucket for an environment exist, then writes the database id
 * into wrangler.jsonc. Safe to run on every deploy, and locally after `wrangler login` so that
 * local commands (seed, time travel) reach the real database.
 *
 * Usage: CLOUDFLARE_ENV=dev node scripts/cloudflare/prepare.mjs   (empty CLOUDFLARE_ENV = production)
 */
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'

import { isMissingBucketError, patchDatabaseId, resourcesFor } from './config.mjs'

const env = process.env.CLOUDFLARE_ENV || ''
const configPath = 'wrangler.jsonc'
// Databases and buckets live near Whistler (western North America).
const LOCATION = 'wnam'

const wrangler = (...args) =>
  execFileSync('pnpm', ['exec', 'wrangler', ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, FORCE_COLOR: '0' },
  })

const { database, bucket } = resourcesFor(readFileSync(configPath, 'utf8'), env)
console.log(`Environment: ${env || 'production'}  database: ${database}  bucket: ${bucket}`)

const findDb = () => JSON.parse(wrangler('d1', 'list', '--json')).find((d) => d.name === database)
let db = findDb()
if (!db) {
  console.log(`Creating D1 database ${database}`)
  wrangler('d1', 'create', database, '--location', LOCATION, '--update-config=false')
  db = findDb()
}
if (!db?.uuid) throw new Error(`Could not find or create D1 database ${database}`)

try {
  wrangler('r2', 'bucket', 'info', bucket)
} catch (err) {
  const output = `${err.stdout ?? ''}${err.stderr ?? ''}`
  if (!isMissingBucketError(output)) throw err
  console.log(`Creating R2 bucket ${bucket}`)
  wrangler('r2', 'bucket', 'create', bucket, '--location', LOCATION)
}

writeFileSync(configPath, patchDatabaseId(readFileSync(configPath, 'utf8'), database, db.uuid))
console.log(`wrangler.jsonc now points ${database} at ${db.uuid}`)
