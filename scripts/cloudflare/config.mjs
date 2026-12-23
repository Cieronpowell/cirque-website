// Pure helpers for prepare.mjs, kept separate so they can be unit tested.

/** Reads the D1 database name and R2 bucket name for a wrangler environment ('' = production). */
export function resourcesFor(configText, env) {
  const text = stripComments(configText)
  const config = JSON.parse(text.replace(/,(\s*[}\]])/g, '$1'))
  const scope = env ? config.env?.[env] : config
  if (!scope) throw new Error(`No "${env}" environment in wrangler.jsonc`)
  return {
    workerName: scope.name,
    database: scope.d1_databases?.[0]?.database_name,
    bucket: bucketFor(scope, 'R2'),
    backupBucket: bucketFor(scope, 'BACKUPS'),
    remote: scope.d1_databases?.[0]?.remote ?? false,
    routes: scope.routes,
  }
}

const bucketFor = (scope, binding) => scope.r2_buckets?.find((b) => b.binding === binding)?.bucket_name

/** Sets the database_id that follows `"database_name": "<name>"`, leaving everything else as is. */
export function patchDatabaseId(configText, databaseName, id) {
  const pattern = new RegExp(
    `("database_name":\\s*"${escape(databaseName)}",[\\s\\S]*?"database_id":\\s*")[^"]*(")`,
  )
  if (!pattern.test(configText)) throw new Error(`database ${databaseName} not found in wrangler.jsonc`)
  return configText.replace(pattern, `$1${id}$2`)
}

function escape(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function stripComments(text) {
  // Removes // line comments that are not inside strings.
  return text
    .split('\n')
    .map((line) => {
      let inString = false
      for (let i = 0; i < line.length; i++) {
        const ch = line[i]
        if (ch === '"' && line[i - 1] !== '\\') inString = !inString
        if (!inString && ch === '/' && line[i + 1] === '/') return line.slice(0, i)
      }
      return line
    })
    .join('\n')
}

/**
 * Which site a branch deploys to. Returns null for branches that never deploy.
 * `env` is the wrangler environment ('' = top level = production).
 */
export function deployTarget(refName) {
  if (refName === 'master') return { env: '', site: 'production', suffix: 'PRODUCTION', lockBranch: 'master' }
  if (refName === 'develop') return { env: 'dev', site: 'dev', suffix: 'DEV', lockBranch: 'develop' }
  return null
}

/** Secrets every Worker gets. Each value comes from the GitHub secret <NAME>_<DEV|PRODUCTION>. */
export const WORKER_SECRETS = [
  { name: 'PAYLOAD_SECRET', required: true },
  // Ticketing (docs/ticketing.md). Optional until Square and Resend are set up; online sales stay
  // closed and emails are only logged without them.
  { name: 'SQUARE_ACCESS_TOKEN', required: false },
  { name: 'SQUARE_LOCATION_ID', required: false },
  { name: 'SQUARE_APPLICATION_ID', required: false },
  { name: 'SQUARE_WEBHOOK_SIGNATURE_KEY', required: false },
  { name: 'RESEND_API_KEY', required: false },
  // Apple Wallet passes (docs/ticketing.md). Not offered to fans until both are set.
  { name: 'APPLE_PASS_CERT', required: false },
  { name: 'APPLE_PASS_KEY', required: false },
  // Only if Apple replaces the intermediate certificate in src/lib/wallet/wwdr.ts.
  { name: 'APPLE_WWDR_CERT', required: false },
]

/**
 * Builds the {NAME: value} object for `wrangler deploy --secrets-file`.
 * Never falls back from production to dev values; missing required secrets throw.
 */
export function workerSecrets(allSecrets, suffix, list = WORKER_SECRETS) {
  const out = {}
  const missing = []
  for (const { name, required } of list) {
    const value = allSecrets[`${name}_${suffix}`]
    if (value) out[name] = value
    else if (required) missing.push(`${name}_${suffix}`)
  }
  if (missing.length) throw new Error(`Missing GitHub secret(s): ${missing.join(', ')}`)
  return out
}

/** True when `wrangler r2 bucket info` failed because the bucket doesn't exist. */
export function isMissingBucketError(output) {
  return /does not exist|not found|10006/i.test(output)
}

/** Parses toJSON(secrets) without ever echoing its content (JSON errors quote the input). */
export function parseAllSecrets(text) {
  try {
    return JSON.parse(text || '{}')
  } catch {
    throw new Error('ALL_SECRETS is not valid JSON (content not shown).')
  }
}
