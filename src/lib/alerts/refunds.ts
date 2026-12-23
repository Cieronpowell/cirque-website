import type { AlertInput } from './index'

/** A refund that didn't go through. One key per order, however many ways Square reports it. */
export const refundFailedAlert = (
  collection: 'orders' | 'merch-orders',
  order: { id: number; orderNumber: string; total?: number | null; buyerEmail: string },
  why: string,
  err?: unknown,
): AlertInput => ({
  kind: 'refund',
  key: `refund:${order.orderNumber}`,
  title: `Order ${order.orderNumber}: the refund failed`,
  detail: `${why} ${order.buyerEmail} is still owed the money (the order was ${order.total ?? 0} CAD). Refund it in Square.`,
  err,
  link: `/admin/collections/${collection}/${order.id}`,
})
