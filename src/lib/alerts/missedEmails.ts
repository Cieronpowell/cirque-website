import type { Payload, Where } from 'payload'

import { isFeatureOn } from '../featureFlags'
import { raiseAlert } from './index'

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

export const ticketEmailKey = (orderNumber: string) => `ticket-email:${orderNumber}`
export const merchEmailKey = (orderNumber: string) => `merch-email:${orderNumber}`

const SOURCES = [
  { collection: 'orders', key: ticketEmailKey, what: 'tickets', statuses: ['paid', 'comp'] },
  { collection: 'merch-orders', key: merchEmailKey, what: 'merch confirmation', statuses: ['paid'] },
] as const

/**
 * Finds recent paid orders whose email never went out and never raised an alert: the Worker can be
 * cut off between taking a payment and sending the email. Each order is only ever raised once, so
 * marking its alert as fixed keeps it quiet. Run hourly.
 */
export async function findMissedEmails(payload: Payload, now = new Date()): Promise<void> {
  if (!(await isFeatureOn(payload, 'problemAlerts'))) return
  const unsent = (statuses: readonly string[]): Where => ({
    and: [
      { status: { in: [...statuses] } },
      { emailSentAt: { exists: false } },
      // Give the sale time to finish.
      { paidAt: { less_than: new Date(now.getTime() - 10 * MINUTE).toISOString() } },
      { paidAt: { greater_than: new Date(now.getTime() - 7 * DAY).toISOString() } },
    ],
  })
  for (const { collection, key, what, statuses } of SOURCES) {
    const { docs } = await payload.find({
      collection,
      where: unsent(statuses),
      select: { orderNumber: true, buyerEmail: true },
      sort: '-paidAt',
      pagination: false,
      depth: 0,
      overrideAccess: true,
    })
    const known = new Set<string>()
    // In batches: D1 allows 100 variables per query.
    for (let i = 0; i < docs.length; i += 80) {
      const { docs: raised } = await payload.find({
        collection: 'alerts',
        where: { key: { in: docs.slice(i, i + 80).map((o) => key(o.orderNumber)) } },
        select: { key: true },
        pagination: false,
        depth: 0,
        overrideAccess: true,
      })
      for (const a of raised) known.add(a.key)
    }
    // Each takes a few queries, and a Worker may only make so many. The next run gets the rest.
    for (const o of docs.filter((o) => !known.has(key(o.orderNumber))).slice(0, 50)) {
      await raiseAlert(
        payload,
        {
          kind: 'email',
          key: key(o.orderNumber),
          title: `Order ${o.orderNumber}: the ${what} email was never sent`,
          detail: `${o.buyerEmail} has paid but has had no email. Open the order and press the resend button.`,
          link: `/admin/collections/${collection}/${o.id}`,
        },
        now,
      )
    }
  }
}
