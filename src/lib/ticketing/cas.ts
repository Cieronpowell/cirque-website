import { and, eq, inArray, isNull, or, type SQL } from '@payloadcms/db-d1-sqlite/drizzle'
import type { Payload } from 'payload'

type Table = Record<string, unknown> & { id: unknown; status: unknown }
type Drizzle = {
  update: (t: Table) => {
    set: (v: Record<string, unknown>) => {
      where: (w: unknown) => { returning: (r: Record<string, unknown>) => Promise<Array<{ id: unknown }>> }
    }
  }
}

/** Collections whose rows are changed directly: ticketing and merch, plus the event plans in src/lib/plan. */
export type CasCollection = 'orders' | 'tickets' | 'guests' | 'merch-orders' | 'run-sheets' | 'money-plans' | 'ticket-offers' | 'waitlist'

/** Payload names a collection's table after its slug, with underscores. */
function tableOf(payload: Payload, collection: CasCollection) {
  const db = payload.db as unknown as { drizzle: Drizzle; tables: Record<string, Table> }
  return { drizzle: db.drizzle, table: db.tables[collection.replaceAll('-', '_')] }
}

/**
 * Changes a row's status only if it is still one of `from`, in a single SQL statement, and
 * says whether this call made the change. Payload's own update reads then writes, so two
 * webhooks (or two door scanners) could both "win"; this can't. Works on D1 and SQLite.
 */
export async function compareAndSetStatus(
  payload: Payload,
  collection: CasCollection,
  id: number | string,
  from: string[],
  set: Record<string, unknown>,
): Promise<boolean> {
  const { drizzle, table } = tableOf(payload, collection)
  const rows = await drizzle
    .update(table)
    .set({ ...set, updatedAt: new Date().toISOString() })
    .where(and(eq(table.id as never, Number(id)), inArray(table.status as never, from)))
    .returning({ id: table.id })
  return rows.length > 0
}

/**
 * Writes plain columns of one row directly. Payload's update rewrites the whole document
 * (including array rows), so two webhooks updating the same order at once can collide on D1.
 * Group fields are flattened with an underscore, e.g. `square_paymentId`.
 */
export async function setColumns(
  payload: Payload,
  collection: CasCollection,
  id: number | string,
  set: Record<string, unknown>,
): Promise<void> {
  const { drizzle, table } = tableOf(payload, collection)
  for (const key of Object.keys(set)) {
    if (!(key in table)) throw new Error(`Unknown column ${collection}.${key}`)
  }
  await drizzle
    .update(table)
    .set({ ...set, updatedAt: new Date().toISOString() })
    .where(eq(table.id as never, Number(id)))
    .returning({ id: table.id })
}

/**
 * Writes plain columns only if each `guard` column still holds the value we read (null or ''
 * both mean empty), in one SQL statement, and says whether it wrote. Use it for read-modify-write
 * changes such as adding to a running total, so two webhooks can't both add.
 */
export async function setColumnsIf(
  payload: Payload,
  collection: CasCollection,
  id: number | string,
  guard: Record<string, unknown>,
  set: Record<string, unknown>,
): Promise<boolean> {
  const { drizzle, table } = tableOf(payload, collection)
  for (const key of [...Object.keys(set), ...Object.keys(guard)]) {
    if (!(key in table)) throw new Error(`Unknown column ${collection}.${key}`)
  }
  const conditions: SQL[] = [eq(table.id as never, Number(id))]
  for (const [key, value] of Object.entries(guard)) {
    conditions.push(
      value == null || value === ''
        ? (or(isNull(table[key] as never), eq(table[key] as never, '' as never)) as SQL)
        : eq(table[key] as never, value as never),
    )
  }
  const rows = await drizzle
    .update(table)
    .set({ ...set, updatedAt: new Date().toISOString() })
    .where(and(...conditions))
    .returning({ id: table.id })
  return rows.length > 0
}
