#!/usr/bin/env node
/**
 * Makes sure the D1 database and R2 bucket for an environment exist, then writes the database id
 * into wrangler.jsonc (in the CI checkout only). Safe to run on every deploy.
 *
 * Usage: CLOUDFLARE_ENV=dev node scripts/cloudflare/prepare.mjs   (empty CLOUDFLARE_ENV = production)
 * Needs CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'

import { patchDatabaseId, resourcesFor } from './config.mjs'

const env = process.env.CLOUDFLARE_ENV || ''
const configPath = 'wrangler.jsonc'
const wrangler = (...args) =>
  execFileSync('pnpm', ['exec', 'wrangler', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })

const { database, bucket } = resourcesFor(readFileSync(configPath, 'utf8'), env)
console.log(`Environment: ${env || 'production'}  database: ${database}  bucket: ${bucket}`)

const findDb = () => JSON.parse(wrangler('d1', 'list', '--json')).find((d) => d.name === database)
let db = findDb()
if (!db) {
  console.log(`Creating D1 database ${database}`)
  wrangler('d1', 'create', database)
  db = findDb()
}
if (!db?.uuid) throw new Error(`Could not find or create D1 database ${database}`)

const buckets = wrangler('r2', 'bucket', 'list')
if (!new RegExp(`name:\\s+${bucket}\\s*$`, 'm').test(buckets)) {
  console.log(`Creating R2 bucket ${bucket}`)
  wrangler('r2', 'bucket', 'create', bucket)
}

writeFileSync(configPath, patchDatabaseId(readFileSync(configPath, 'utf8'), database, db.uuid))
console.log(`wrangler.jsonc now points ${database} at ${db.uuid}`)
