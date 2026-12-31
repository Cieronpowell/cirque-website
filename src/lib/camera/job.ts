import type { Payload } from 'payload'

import type { Event, Order, Ticket } from '@/payload-types'
import { clearAlert, raiseAlert } from '../alerts'
import { isFeatureOn } from '../featureFlags'
import { setColumnsIf } from '../ticketing/cas'
import { siteUrl } from '../ticketing/env'
import { getTicketingSettings } from '../ticketing/settings'
import { photosEmail } from './email'
import { deletedAfter, KEEP_DAYS } from './rules'

const DAY = 24 * 3_600_000
/** Old news after this, so an email that couldn't be sent is dropped. */
const EMAIL_FOR_DAYS = 2
/** Per hour, so one run can't take too long. The next run carries on. */
const MAX_EMAILS = 200
const MAX_DELETES = 200
/** The email service only takes a few a second. */
const PAUSE_MS = 500
const ALERT_KEY = 'photos-email'

const newest = <T extends { developsAt: string }>(shots: T[]) => shots.reduce((a, b) => (a.developsAt > b.developsAt ? a : b)).developsAt

/** Tells each buyer, once, that photos on their tickets have developed. Returns how many were told. */
export async function emailReadyPhotos(payload: Payload, now = new Date(), pause = PAUSE_MS): Promise<number> {
  if (!(await isFeatureOn(payload, 'nightCamera'))) return 0
  const live = { in: ['valid', 'checked-in'] }
  const developed = {
    less_than_equal: now.toISOString(),
    greater_than: new Date(now.getTime() - EMAIL_FOR_DAYS * DAY).toISOString(),
  }
  const { supportEmail } = await getTicketingSettings(payload)
  const tried = new Set<number>()
  let sent = 0
  let failed = 0
  let lastError: unknown
  while (tried.size < MAX_EMAILS) {
    const { docs } = await payload.find({
      collection: 'shots',
      where: {
        and: [
          { developsAt: developed },
          { 'ticket.status': live },
          { 'ticket.order.photosEmailAt': { exists: false } },
          // Few enough to stay under D1's limit on values in one query.
          ...(tried.size ? [{ 'ticket.order': { not_in: [...tried].slice(-50) } }] : []),
        ],
      },
      sort: 'id',
      limit: 1,
      depth: 2,
      overrideAccess: true,
    })
    const ticket = docs[0]?.ticket as Ticket | undefined
    const order = ticket?.order as Order | undefined
    if (!order || typeof order !== 'object' || tried.has(order.id)) break
    tried.add(order.id)

    const { docs: shots } = await payload.find({
      collection: 'shots',
      where: { and: [{ 'ticket.order': { equals: order.id } }, { 'ticket.status': live }, { developsAt: developed }] },
      sort: 'ticket',
      limit: 0,
      depth: 1,
      overrideAccess: true,
    })
    const cameras = new Map<string, number>()
    for (const s of shots) {
      const { code } = s.ticket as Ticket
      cameras.set(code, (cameras.get(code) ?? 0) + 1)
    }
    // Marked first, so two runs at once can't both send it. Unmarked again if it doesn't go.
    const at = now.toISOString()
    if (!(await setColumnsIf(payload, 'orders', order.id, { photosEmailAt: null }, { photosEmailAt: at }))) continue
    try {
      const mail = photosEmail({
        siteUrl: siteUrl(),
        buyerName: order.buyerName,
        event: (docs[0].event as Event).title,
        cameras: [...cameras].map(([code, photos]) => ({ code, photos })),
        deletedOn: deletedAfter(new Date(newest(shots))),
        supportEmail,
      })
      await payload.sendEmail({ to: order.buyerEmail, ...mail, ...(supportEmail ? { replyTo: supportEmail } : {}) })
      sent++
      failed = 0
    } catch (err) {
      await setColumnsIf(payload, 'orders', order.id, { photosEmailAt: at }, { photosEmailAt: null })
      payload.logger.error({ err, order: order.orderNumber }, 'Photos email failed')
      lastError = err
      // Several in a row means the service is down or today's allowance is used up.
      if (++failed >= 3) break
    }
    await new Promise((done) => setTimeout(done, pause))
  }
  if (lastError) {
    await raiseAlert(payload, {
      kind: 'email',
      key: ALERT_KEY,
      title: 'Some "your photos are ready" emails failed',
      detail: `The site tries again every hour for ${EMAIL_FOR_DAYS} days. Fans can still see their photos from their tickets page.`,
      err: lastError,
    })
  } else if (sent) await clearAlert(payload, ALERT_KEY)
  return sent
}

/**
 * Deletes photos that were never put on the site, with their files, a while after they develop. Runs
 * with the feature off too: fans were told their photos would go.
 */
export async function deleteOldShots(payload: Payload, now = new Date()): Promise<number> {
  const { docs } = await payload.find({
    collection: 'shots',
    where: {
      and: [{ status: { not_equals: 'shared' } }, { developsAt: { less_than_equal: new Date(now.getTime() - KEEP_DAYS * DAY).toISOString() } }],
    },
    sort: 'developsAt',
    limit: MAX_DELETES,
    depth: 0,
    select: {},
    overrideAccess: true,
  })
  let deleted = 0
  let lastError: unknown
  for (const { id } of docs) {
    // One stuck photo mustn't keep the rest.
    try {
      await payload.delete({ collection: 'shots', id, overrideAccess: true })
      deleted++
    } catch (err) {
      lastError = err
    }
  }
  if (lastError) throw lastError
  return deleted
}
