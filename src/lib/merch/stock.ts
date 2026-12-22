import { and, eq, gt, inArray, or, sql } from '@payloadcms/db-d1-sqlite/drizzle'
import type { Payload } from 'payload'

import type { Merch } from '@/payload-types'
import { mediaOf } from '../media'
import { toCents } from '../ticketing/money'
import type { ShopProduct } from './cart'
import type { MerchSize } from './sizes'

type Column = never
type SumQuery = {
  select: (cols: Record<string, unknown>) => {
    from: (t: unknown) => {
      innerJoin: (t: unknown, on: unknown) => {
        where: (w: unknown) => { groupBy: (...c: Column[]) => Promise<Array<{ product: number; size: string; quantity: number }>> }
      }
    }
  }
}

const key = (productId: number | string, size: string) => `${productId}|${size}`

/**
 * How many of each product and size are taken: in paid orders, or held by a checkout that hasn't
 * timed out. Added up by the database, so the shop stays quick however many orders there are.
 */
export async function soldBySize(payload: Payload, productIds: Array<number | string>, now: Date): Promise<Map<string, number>> {
  if (!productIds.length) return new Map()
  const db = payload.db as unknown as { drizzle: SumQuery; tables: Record<string, Record<string, Column>> }
  const orders = db.tables.merch_orders
  const items = db.tables.merch_orders_items
  const out = new Map<string, number>()
  // In batches: D1 allows 100 variables per query.
  for (let i = 0; i < productIds.length; i += 50) {
    const rows = await db.drizzle
      .select({ product: items.product, size: items.size, quantity: sql<number>`sum(${items.quantity})` })
      .from(items)
      .innerJoin(orders, eq(items._parentID, orders.id))
      .where(
        and(
          inArray(items.product, productIds.slice(i, i + 50).map(Number) as never),
          or(
            eq(orders.status, 'paid' as never),
            and(eq(orders.status, 'pending' as never), gt(orders.expiresAt, now.toISOString() as never)),
          ),
        ),
      )
      .groupBy(items.product, items.size)
    for (const r of rows) out.set(key(r.product, r.size), Number(r.quantity))
  }
  return out
}

type ItemUpdate = {
  update: (t: unknown) => { set: (v: { size: string }) => { where: (w: unknown) => { returning: (r: unknown) => Promise<unknown[]> } } }
}

/** Changes an order line's size only if it is still `from`, in one SQL statement, and says whether it did. */
export async function setItemSize(payload: Payload, itemId: string, from: string, to: string): Promise<boolean> {
  const db = payload.db as unknown as { drizzle: ItemUpdate; tables: Record<string, Record<string, Column>> }
  const items = db.tables.merch_orders_items
  const rows = await db.drizzle
    .update(items)
    .set({ size: to })
    .where(and(eq(items.id, itemId as never), eq(items.size, from as never)))
    .returning({ id: items.id })
  return rows.length > 0
}

/** A product's stock less what's taken. Can go below 0, which means it is oversold. */
export function leftOf(product: Pick<Merch, 'id' | 'stock'>, size: string, sold: Map<string, number>) {
  const stocked = product.stock?.find((s) => s.size === size)?.quantity ?? 0
  return stocked - (sold.get(key(product.id, size)) ?? 0)
}

/** Sold through our own shop: it has a price and stock. Otherwise the page shows its Buy link, if any. */
export const inShop = (p: Pick<Merch, 'price' | 'stock' | 'available'>) =>
  Boolean(p.available) && toCents(p.price) > 0 && (p.stock?.length ?? 0) > 0

export function toShopProduct(p: Merch, sold: Map<string, number>): ShopProduct {
  const img = mediaOf(p.image)
  return {
    id: String(p.id),
    name: p.name,
    price: toCents(p.price),
    image: img ? { url: img.url, alt: img.alt, srcSet: img.srcSet } : null,
    sizes: (p.stock ?? []).map((s) => ({ size: s.size as MerchSize, left: Math.max(0, leftOf(p, s.size, sold)) })),
  }
}

/** Everything for sale in our own shop, with what's left of each size. */
export async function shopProducts(payload: Payload, items: Merch[], now = new Date()): Promise<ShopProduct[]> {
  const selling = items.filter(inShop)
  const sold = await soldBySize(payload, selling.map((p) => p.id), now)
  return selling.map((p) => toShopProduct(p, sold))
}
