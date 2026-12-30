import type { Event, TicketTier } from '@/payload-types'
import { clearAlert, raiseAlert } from '../alerts'
import { isFeatureOn } from '../featureFlags'
import { wallTimeToIso } from '../format'
import { mapLinkOf, placeOf } from '../venues'
import { setColumnsIf } from './cas'
import { dayBeforeEmail } from './dayBeforeEmail'
import { getTicketingSettings, type TicketingDeps } from './service'

const TZ = 'America/Vancouver'
/** Noon the day before, Whistler time. An hourly job that was down still catches up until 9 PM. */
const FROM_HOUR = 12
const UNTIL_HOUR = 21
/** Per run, so one run stays short. The next hour gets the rest. */
export const MAX_PER_RUN = 80
/** Resend takes 10 emails a second, shared with tickets being sold at the same time. */
const GAP_MS = 200

const whistlerDay = (at: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, dateStyle: 'short' }).format(at)
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
const at = (day: string, hour: number) => wallTimeToIso(`${day}T${String(hour).padStart(2, '0')}:00`)

/** When today's emails started going out and which events they are for, or null outside sending hours. */
export function dayBeforeWindow(now: Date) {
  const today = whistlerDay(now)
  const opens = at(today, FROM_HOUR)
  if (now.toISOString() < opens || now.toISOString() >= at(today, UNTIL_HOUR)) return null
  return { opens, eventsFrom: at(addDays(today, 1), 0), eventsBefore: at(addDays(today, 2), 0) }
}

/** The address itself was refused, so everyone else's email can still go. Anything else means Resend is down or its limit is used up. */
const badAddress = (err: unknown) => [400, 422].includes((err as { status?: number })?.status ?? 0)

const alertKey = (eventId: number) => `day-before-email:${eventId}`

/**
 * Emails everyone with tickets for tomorrow's events: door time, venue and their tickets. Run hourly;
 * each order gets it once. Someone who buys after noon is skipped, as their tickets have only just arrived.
 */
export async function sendDayBeforeEmails(deps: TicketingDeps, wait = (ms: number) => new Promise((done) => setTimeout(done, ms))) {
  const { payload } = deps
  const now = deps.now ? deps.now() : new Date()
  const window = dayBeforeWindow(now)
  if (!window || !(await isFeatureOn(payload, 'dayBeforeEmail'))) return { sent: 0, failed: 0 }
  const { docs: events } = await payload.find({
    collection: 'events',
    where: {
      and: [
        { _status: { equals: 'published' } },
        { date: { greater_than_equal: window.eventsFrom } },
        { date: { less_than: window.eventsBefore } },
      ],
    },
    joins: false,
    sort: 'date',
    pagination: false,
    // For the venue.
    depth: 1,
    overrideAccess: true,
  })
  const total = { sent: 0, failed: 0 }
  for (const event of events) {
    const result = await sendForEvent(deps, event, window.opens, now, MAX_PER_RUN - total.sent - total.failed, wait)
    total.sent += result.sent
    total.failed += result.failed
    if (result.stopped || total.sent + total.failed >= MAX_PER_RUN) break
  }
  return total
}

async function sendForEvent(deps: TicketingDeps, event: Event, opens: string, now: Date, limit: number, wait: (ms: number) => Promise<unknown>) {
  const { payload } = deps
  const result = { sent: 0, failed: 0, stopped: false }
  const { docs: due } = await payload.find({
    collection: 'orders',
    where: {
      and: [
        { event: { equals: event.id } },
        { status: { in: ['paid', 'comp'] } },
        { paidAt: { less_than: opens } },
        // One sent before today was for a date the event has since moved from.
        { or: [{ dayBeforeSentAt: { exists: false } }, { dayBeforeSentAt: { less_than: opens } }] },
      ],
    },
    select: { orderNumber: true, buyerName: true, buyerEmail: true, accessToken: true, dayBeforeSentAt: true },
    sort: 'id',
    pagination: false,
    depth: 0,
    overrideAccess: true,
    showHiddenFields: true,
  })
  if (!due.length) return result
  // Every ticket for the night: naming each order would pass the database's limit of 100 values per query.
  const { docs: tickets } = await payload.find({
    collection: 'tickets',
    where: { and: [{ event: { equals: event.id } }, { status: { equals: 'valid' } }] },
    select: { code: true, order: true, tier: true },
    sort: 'id',
    pagination: false,
    depth: 0,
    overrideAccess: true,
  })
  const byOrder = new Map<unknown, typeof tickets>()
  for (const t of tickets) byOrder.set(t.order, [...(byOrder.get(t.order) ?? []), t])
  // The limit comes after leaving out orders whose tickets are all void, so those never use up the hour's places.
  const orders = due.filter((o) => byOrder.has(o.id)).slice(0, limit)
  const { docs: tiers } = await payload.find({
    collection: 'ticket-tiers',
    where: { event: { equals: event.id } },
    select: { name: true },
    pagination: false,
    depth: 0,
    overrideAccess: true,
  })
  const tierNames = new Map(tiers.map((t: Pick<TicketTier, 'id' | 'name'>) => [t.id, t.name]))
  const settings = await getTicketingSettings(payload)
  const appleWallet = Boolean(deps.appleWallet) && (await isFeatureOn(payload, 'appleWallet'))
  const place = placeOf(event)

  let lastError: unknown
  for (const order of orders) {
    const mine = byOrder.get(order.id)!
    // Marked before sending, so two runs at once can't both send it. If the Worker is cut off in between,
    // this order goes without: they still have their first email, and two copies would be worse.
    const mark = { dayBeforeSentAt: now.toISOString() }
    if (!(await setColumnsIf(payload, 'orders', order.id, { dayBeforeSentAt: order.dayBeforeSentAt }, mark))) continue
    const mail = dayBeforeEmail({
      siteUrl: deps.siteUrl,
      accessToken: order.accessToken,
      buyerName: order.buyerName,
      event: {
        title: event.title,
        date: event.date,
        venue: place.name,
        address: place.venue?.address,
        city: place.city,
        mapUrl: place.venue && mapLinkOf(place.venue),
      },
      tickets: mine.map((t) => ({ code: t.code, tierName: tierNames.get(t.tier as number) ?? 'Ticket' })),
      supportEmail: settings.supportEmail,
      appleWallet,
    })
    try {
      if (result.sent + result.failed) await wait(GAP_MS)
      await payload.sendEmail({ to: order.buyerEmail, ...mail, ...(settings.supportEmail ? { replyTo: settings.supportEmail } : {}) })
      result.sent += 1
    } catch (err) {
      payload.logger.error({ err, order: order.orderNumber }, 'Day-before email failed')
      result.failed += 1
      if (badAddress(err)) {
        // Stays marked: trying the same address again won't help, but a person can fix it.
        await raiseAlert(payload, {
          kind: 'email',
          key: `day-before-address:${order.orderNumber}`,
          title: `Order ${order.orderNumber}: the day-before email was refused`,
          detail: `${order.buyerEmail} looks like a bad address. If you can reach them, correct it on the order and press Resend tickets.`,
          err,
          link: `/admin/collections/orders/${order.id}`,
        })
        continue
      }
      await setColumnsIf(payload, 'orders', order.id, mark, { dayBeforeSentAt: order.dayBeforeSentAt ?? null })
      lastError = err
      result.stopped = true
      break
    }
  }
  if (result.stopped) {
    await raiseAlert(payload, {
      kind: 'email',
      key: alertKey(event.id),
      title: `${event.title}: the day-before emails stopped part way`,
      detail:
        'It tries again every hour until 9 PM the day before, and closes itself once they have all gone. Everyone still has the tickets from their first email. If the error mentions a quota, the Resend plan is too small.',
      err: lastError,
      link: `/admin/collections/events/${event.id}`,
    })
  } else if (result.sent) await clearAlert(payload, alertKey(event.id))
  return result
}
