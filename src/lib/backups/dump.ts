/**
 * Turns the whole D1 database into a .sql file that `wrangler d1 execute --file` can load again.
 *
 * Read through the Worker's own database binding rather than Cloudflare's export API: that would need
 * an account-wide API token inside the site, and it blocks every other query while it runs.
 */

/** D1 refuses a statement over 100,000 bytes, so longer values are added a piece at a time. */
export const MAX_STATEMENT_BYTES = 90_000

export type DumpInfo = { made: string; tables: Record<string, number> }

type SchemaRow = { type: string; name: string; sql: string }

const id = (name: string) => `"${name.replaceAll('"', '""')}"`
const bytes = (s: string) => new TextEncoder().encode(s).length

/** Splits text into pieces of at most `max` bytes once quoted, never through the middle of a character. */
function pieces(text: string, max: number): string[] {
  const out: string[] = []
  let piece = ''
  let size = 0
  for (const ch of text) {
    const n = ch === "'" ? 2 : bytes(ch)
    if (size + n > max) {
      out.push(piece)
      piece = ''
      size = 0
    }
    piece += ch
    size += n
  }
  return [...out, piece]
}

/** The INSERT for one row, whose values are already SQL literals (from SQLite's own quote()). */
export function insertStatements(table: string, columns: string[], values: string[], max = MAX_STATEMENT_BYTES): string[] {
  const insert = (v: string[]) => `INSERT INTO ${id(table)} (${columns.map(id).join(',')}) VALUES (${v.join(',')});`
  const whole = insert(values)
  if (bytes(whole) <= max) return [whole]

  const key = columns.indexOf('id')
  if (key < 0) throw new Error(`A row in ${table} is too long to back up and has no id to add to`)
  const short = [...values]
  const updates: string[] = []
  // Longest first, until what is left fits in one statement.
  const byLength = values.map((v, i) => ({ i, size: bytes(v) })).sort((a, b) => b.size - a.size)
  for (const { i } of byLength) {
    if (bytes(insert(short)) <= max) break
    if (i === key || !values[i].startsWith("'")) continue
    short[i] = "''"
    const text = values[i].slice(1, -1).replaceAll("''", "'")
    for (const piece of pieces(text, max - 1000)) {
      const col = id(columns[i])
      updates.push(`UPDATE ${id(table)} SET ${col} = ${col} || '${piece.replaceAll("'", "''")}' WHERE "id" = ${values[key]};`)
    }
  }
  if (bytes(insert(short)) > max) throw new Error(`A row in ${table} is too long to back up`)
  return [insert(short), ...updates]
}

/** Reads every table and returns the .sql text, with what it holds on its first line. */
export async function dumpDatabase(db: D1Database, now: Date): Promise<{ sql: string; info: DumpInfo }> {
  const { results: schema } = await db
    .prepare(
      // Leaves out SQLite's and Cloudflare's own tables, which can't be created by hand.
      `SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL
       AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\' ORDER BY name`,
    )
    .all<SchemaRow>()
  const tables = schema.filter((s) => s.type === 'table')
  if (!tables.length) throw new Error('The database has no tables, so there is nothing to back up')

  const infos = await db.batch<{ name: string }>(tables.map((t) => db.prepare(`PRAGMA table_info(${id(t.name)})`)))
  const columns = infos.map((r) => r.results.map((c) => c.name))

  // One batch is one transaction, so an order and its tickets are always from the same moment.
  // quote() writes each value as SQL itself, which keeps large numbers and files exact.
  const rows = await db.batch<Record<string, string>>(
    tables.map((t, i) => db.prepare(`SELECT ${columns[i].map((c, n) => `quote(${id(c)}) AS c${n}`).join(',')} FROM ${id(t.name)}`)),
  )

  const info: DumpInfo = { made: now.toISOString(), tables: {} }
  const lines = ['PRAGMA defer_foreign_keys=TRUE;', ...tables.map((t) => `${t.sql};`)]
  tables.forEach((t, i) => {
    const { results } = rows[i]
    info.tables[t.name] = results.length
    for (const row of results) lines.push(...insertStatements(t.name, columns[i], columns[i].map((_, n) => row[`c${n}`])))
  })
  for (const s of schema) if (s.type !== 'table') lines.push(`${s.sql};`)
  return { sql: `-- ${JSON.stringify(info)}\n${lines.join('\n')}\n`, info }
}
