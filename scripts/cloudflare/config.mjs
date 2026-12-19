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
    bucket: scope.r2_buckets?.[0]?.bucket_name,
  }
}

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
