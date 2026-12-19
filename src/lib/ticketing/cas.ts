import { and, eq, inArray } from '@payloadcms/db-d1-sqlite/drizzle'
import type { Payload } from 'payload'

type Table = Record<string, unknown> & { id: unknown; status: unknown }
type Drizzle = {
  update: (t: Table) => {
    set: (v: Record<string, unknown>) => {
      where: (w: unknown) => { returning: (r: Record<string, unknown>) => Promise<Array<{ id: unknown }>> }
    }
  }
}

/**
 * Changes a row's status only if it is still one of `from`, in a single SQL statement, and
 * says whether this call made the change. Payload's own update reads then writes, so two
 * webhooks (or two door scanners) could both "win"; this can't. Works on D1 and SQLite.
 */
export async function compareAndSetStatus(
  payload: Payload,
  collection: 'orders' | 'tickets',
  id: number | string,
  from: string[],
  set: Record<string, unknown>,
): Promise<boolean> {
  const db = payload.db as unknown as { drizzle: Drizzle; tables: Record<string, Table> }
  const table = db.tables[collection]
  const rows = await db.drizzle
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
  collection: 'orders' | 'tickets',
  id: number | string,
  set: Record<string, unknown>,
): Promise<void> {
  const db = payload.db as unknown as { drizzle: Drizzle; tables: Record<string, Table> }
  const table = db.tables[collection]
  for (const key of Object.keys(set)) {
    if (!(key in table)) throw new Error(`Unknown column ${collection}.${key}`)
  }
  await db.drizzle
    .update(table)
    .set({ ...set, updatedAt: new Date().toISOString() })
    .where(eq(table.id as never, Number(id)))
    .returning({ id: table.id })
}
