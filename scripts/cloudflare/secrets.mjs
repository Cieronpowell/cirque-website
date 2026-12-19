#!/usr/bin/env node
// Never prints a secret value, on success or failure (its output may be shown in annotations).
// Writes the Worker's secrets to a JSON file for `wrangler deploy --secrets-file`.
// Usage: ALL_SECRETS='${{ toJSON(secrets) }}' SECRET_SUFFIX=DEV node secrets.mjs <out-file>
import { writeFileSync } from 'node:fs'

import { parseAllSecrets, workerSecrets } from './config.mjs'

const [outFile] = process.argv.slice(2)
if (!outFile) throw new Error('Usage: secrets.mjs <out-file>')
const secrets = workerSecrets(parseAllSecrets(process.env.ALL_SECRETS), process.env.SECRET_SUFFIX)
writeFileSync(outFile, JSON.stringify(secrets), { mode: 0o600 })
console.log(`Wrote ${Object.keys(secrets).length} secret(s): ${Object.keys(secrets).join(', ')}`)
