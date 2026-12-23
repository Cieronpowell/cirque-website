import type { Payload } from 'payload'

import { pastWhere, upcomingWhere } from '../eventQueries'
import { isFeatureOn } from '../featureFlags'
import { checkBackups } from '../backups/health'
import { backupStores } from '../backups/stores'
import { accountingReport } from '../ticketing/accounting'
import {
  MAX_PROBLEMS,
  NAG_DAYS,
  comingUp,
  monthRange,
  needsYou,
  nextEvents,
  problemItems,
  type ComingUpRow,
  type HomeEvent,
  type HomeGallery,
  type HomeTier,
  type NeedsItem,
} from './home'

export type HomeData = {
  comingUp: ComingUpRow[]
  needsYou: NeedsItem[]
  /** Whether the Add photos page is switched on. */
  bulkUpload?: boolean
  month: { name: string; ticketsSold: number; ticketSales: number; profit: number; signups: number }
}

const idOf = (v: unknown) => (v && typeof v === 'object' ? (v as { id: number | string }).id : (v as number | string))

/** Loads everything the admin Home screen shows. Admin-only: call it for an admin user. */
export async function loadHomeData(payload: Payload, now = new Date()): Promise<HomeData> {
  const since = new Date(now.getTime() - NAG_DAYS * 86_400_000).toISOString()
  const events = await payload.find({
    collection: 'events',
    // Upcoming, plus events that ended in the last NAG_DAYS (by end date, else start: as needsYou).
    where: {
      or: [
        upcomingWhere(now),
        {
          and: [
            pastWhere(now),
            {
              or: [
                { endDate: { greater_than_equal: since } },
                { and: [{ endDate: { exists: false } }, { date: { greater_than_equal: since } }] },
              ],
            },
          ],
        },
      ],
    },
    sort: 'date',
    pagination: false,
    depth: 1,
    overrideAccess: true,
    select: { title: true, date: true, endDate: true, venue: true, _status: true, image: true, djs: true, lineup: true, ticketUrl: true },
    populate: { djs: { name: true }, media: { filename: true }, venues: { name: true } },
  })
  const docs = events.docs as unknown as HomeEvent[]
  const ids = docs.map((e) => e.id)

  const [tiers, sold, galleries, costs] = ids.length
    ? await Promise.all([
        payload.find({
          collection: 'ticket-tiers',
          where: { event: { in: ids } },
          pagination: false,
          depth: 0,
          overrideAccess: true,
          select: { event: true, capacity: true, active: true },
        }),
        // Counts, not rows, and only for the events Coming up shows, so a big on-sale night stays cheap.
        Promise.all(
          nextEvents(docs, now).map(async (e) => {
            const { totalDocs } = await payload.count({
              collection: 'tickets',
              where: { and: [{ event: { equals: e.id } }, { status: { in: ['valid', 'checked-in'] } }] },
              overrideAccess: true,
            })
            return [e.id, totalDocs] as const
          }),
        ),
        payload.find({
          collection: 'galleries',
          where: { event: { in: ids } },
          pagination: false,
          depth: 0,
          overrideAccess: true,
          select: { event: true, photos: true },
        }),
        payload.find({
          collection: 'ledger-entries',
          where: { and: [{ event: { in: ids } }, { type: { equals: 'expense' } }] },
          pagination: false,
          depth: 0,
          overrideAccess: true,
          select: { event: true },
        }),
      ])
    : [{ docs: [] }, [], { docs: [] }, { docs: [] }]

  const soldByEvent: Record<string, number> = Object.fromEntries(sold)

  const range = monthRange(now)
  const [report, signups, bulkUpload, backupWarning, problems] = await Promise.all([
    accountingReport(payload, { from: range.from, to: range.to }),
    payload.count({
      collection: 'subscribers',
      where: { createdAt: { greater_than_equal: range.start.toISOString() } },
      overrideAccess: true,
    }),
    isFeatureOn(payload, 'bulkPhotoUpload'),
    isFeatureOn(payload, 'backups').then((on) => (on ? checkBackups(backupStores(payload).backups, now) : null)),
    openProblems(payload),
  ])

  return {
    bulkUpload,
    comingUp: comingUp({ events: docs, tiers: tiers.docs as unknown as HomeTier[], soldByEvent }, now),
    needsYou: [
      ...problems,
      ...(backupWarning ? [backupWarning] : []),
      ...needsYou(
        {
          events: docs,
          galleries: galleries.docs as unknown as HomeGallery[],
          eventsWithCosts: (costs.docs as Array<{ event: unknown }>).map((c) => idOf(c.event)),
          bulkUpload,
        },
        now,
      ),
    ],
    month: {
      name: range.name,
      ticketsSold: report.totals.ticketsSold,
      ticketSales: report.totals.ticketSales,
      profit: report.totals.profit,
      signups: signups.totalDocs,
    },
  }
}

/** Open problem alerts, while that feature is on. */
async function openProblems(payload: Payload) {
  if (!(await isFeatureOn(payload, 'problemAlerts'))) return []
  const { docs, totalDocs } = await payload.find({
    collection: 'alerts',
    where: { status: { equals: 'open' } },
    sort: '-lastSeenAt',
    limit: MAX_PROBLEMS,
    depth: 0,
    overrideAccess: true,
    select: { title: true },
  })
  return problemItems(docs, totalDocs)
}
