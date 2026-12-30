import type { Endpoint, PayloadRequest } from 'payload'

import { isAdminUser } from './access'
import { accountingCsv, accountingReport } from './accounting'
import { isTicketCode } from './codes'
import { ticketingDeps, webhookUrl } from './deps'
import { raiseAlert } from '@/lib/alerts'
import { isFeatureOn } from '@/lib/featureFlags'
import { createRateLimiter } from '@/lib/rateLimit'
import { cleanQuery, searchDoorTickets } from './doorSearch'
import { addGuests, checkInGuest, searchDoorGuests } from './guests'
import { rewardAtDoor } from '../stamps/service'
import { checkInTicket, handleSquareWebhook, refundOrder, sendTicketsEmail } from './service'

/** Anyone can send a badly signed message, so don't write to the database for each one. Best effort: each Worker instance counts its own. */
const signatureAlerts = createRateLimiter({ limit: 1, windowMs: 60_000 })

const json = (body: unknown, status = 200) => Response.json(body, { status })
const unauthorized = () => json({ error: 'Please log in.' }, 401)
const forbidden = () => json({ error: 'Admins only.' }, 403)
const lookupOff = () => json({ error: 'Finding people by name is switched off.' }, 404)
/** An id sent as a string or a number, else ''. */
const idFrom = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '')
/** null when allowed, else the response to send. */
const requireAdmin = (req: PayloadRequest) => (!req.user ? unauthorized() : !isAdminUser(req.user) ? forbidden() : null)

/** null when the guest list feature is on, else the response to send. */
const guestListOff = async (req: PayloadRequest) =>
  (await isFeatureOn(req.payload, 'guestList')) ? null : json({ error: 'The guest list is switched off.' }, 404)

async function body(req: PayloadRequest): Promise<Record<string, unknown>> {
  try {
    return ((await req.json?.()) ?? {}) as Record<string, unknown>
  } catch {
    return {}
  }
}

export const ticketingEndpoints: Endpoint[] = [
  {
    // Square → us. Set this URL in the Square Developer dashboard (Webhooks → payment.* and refund.*).
    path: '/square/webhook',
    method: 'post',
    handler: async (req) => {
      // Don't read an unsigned body at all.
      if (!req.headers.get('x-square-hmacsha256-signature')) return json({ ok: false }, 401)
      const raw = (await req.text?.()) ?? ''
      let res: Awaited<ReturnType<typeof handleSquareWebhook>>
      try {
        res = await handleSquareWebhook(ticketingDeps(req.payload), {
          body: raw,
          signature: req.headers.get('x-square-hmacsha256-signature'),
          signatureKey: process.env.SQUARE_WEBHOOK_SIGNATURE_KEY ?? '',
          notificationUrl: webhookUrl(),
        })
      } catch (err) {
        req.payload.logger.error({ err }, 'Square webhook failed')
        await raiseAlert(req.payload, {
          kind: 'webhook',
          key: 'webhook-error',
          title: 'A payment or refund message from Square could not be handled',
          detail: 'Square sends it again for up to a day, so this often sorts itself out. If it keeps happening, compare recent payments and refunds in Square with Orders.',
          err,
        })
        // Not a 200, so Square sends it again.
        return json({ ok: false }, 500)
      }
      if (res.status !== 200) {
        req.payload.logger.warn({ reason: res.reason }, 'Square webhook refused')
        if (res.reason === 'bad signature' && signatureAlerts('all')) {
          await raiseAlert(req.payload, {
            kind: 'webhook',
            key: 'webhook-refused',
            title: 'A message to the Square address was refused',
            detail:
              'Its signature was wrong. If it came from Square, the signature key on the site is out of date: refunds made in Square will not show here, and some paid orders may be slow to finish. If payments and refunds are coming through, it was a stranger and you can ignore it.',
          })
        }
      }
      return json({ ok: res.status === 200 }, res.status)
    },
  },
  {
    path: '/door/check-in',
    method: 'post',
    handler: async (req) => {
      if (!req.user) return unauthorized()
      const data = await body(req)
      const code = typeof data.code === 'string' ? data.code.trim().toUpperCase() : ''
      // From the name lookup, which knows the ticket but never its code.
      const ticketId = idFrom(data.ticketId)
      if (ticketId && !(await isFeatureOn(req.payload, 'doorLookup'))) return lookupOff()
      if (!ticketId && !isTicketCode(code)) return json({ result: 'invalid', message: 'Not a ticket for the Cirque.' })
      // A scan only counts for the event the scanner is set to, so a ticket for another night is never used up.
      const eventId = idFrom(data.eventId)
      if (!eventId) return json({ result: 'invalid', message: 'Pick the event first.' })
      const res = await checkInTicket(req.payload, { ...(ticketId ? { ticketId } : { code }), eventId, user: req.user })
      const reward = res.result === 'ok' ? await rewardAtDoor(req.payload, res.ticket) : null
      return json({ result: res.result, message: res.message, ...(reward && { reward }) })
    },
  },
  {
    // Finds tickets and guests by name or email. POST, so names and emails stay out of addresses and logs.
    path: '/door/search',
    method: 'post',
    handler: async (req) => {
      if (!req.user) return unauthorized()
      // Two features share this search. Each only finds its own.
      const [ticketsOn, guestsOn] = await Promise.all([isFeatureOn(req.payload, 'doorLookup'), isFeatureOn(req.payload, 'guestList')])
      if (!ticketsOn && !guestsOn) return lookupOff()
      const data = await body(req)
      const eventId = idFrom(data.eventId)
      if (!eventId) return json({ error: 'Pick the event first.' }, 400)
      const query = cleanQuery(data.query)
      if (!query) return json({ error: 'Type at least 2 letters.' }, 400)
      const [found, onList] = await Promise.all([
        ticketsOn ? searchDoorTickets(req.payload, { eventId, query }) : { tickets: [], more: false },
        guestsOn ? searchDoorGuests(req.payload, { eventId, query }) : { guests: [], more: false },
      ])
      return json({ tickets: found.tickets, guests: onList.guests, more: found.more || onList.more })
    },
  },
  {
    path: '/door/guest-check-in',
    method: 'post',
    handler: async (req) => {
      if (!req.user) return unauthorized()
      const off = await guestListOff(req)
      if (off) return off
      const data = await body(req)
      const res = await checkInGuest(req.payload, {
        guestId: Number(data.guestId),
        eventId: Number(data.eventId),
        count: Number(data.count ?? 1),
        user: req.user,
      })
      return json(res)
    },
  },
  {
    path: '/guest-list/:eventId/add',
    method: 'post',
    handler: async (req) => {
      const denied = requireAdmin(req) ?? (await guestListOff(req))
      if (denied) return denied
      const data = await body(req)
      const res = await addGuests(req.payload, String(req.routeParams?.eventId), typeof data?.names === 'string' ? data.names : '')
      return res.ok ? json(res) : json({ ok: false, error: res.error }, res.status)
    },
  },
  {
    path: '/orders-admin/:id/refund',
    method: 'post',
    handler: async (req) => {
      const denied = requireAdmin(req)
      if (denied) return denied
      const data = await body(req)
      const reason = typeof data.reason === 'string' && data.reason.trim() ? data.reason.trim() : 'Event cancelled'
      try {
        const res = await refundOrder(ticketingDeps(req.payload), String(req.routeParams?.id), reason)
        return res.ok ? json({ ok: true }) : json({ ok: false, error: res.error }, 400)
      } catch (err) {
        req.payload.logger.error({ err }, 'Refund failed')
        return json({ ok: false, error: (err as Error).message || 'Refund failed' }, 502)
      }
    },
  },
  {
    path: '/orders-admin/:id/resend',
    method: 'post',
    handler: async (req) => {
      const denied = requireAdmin(req)
      if (denied) return denied
      try {
        const res = await sendTicketsEmail(ticketingDeps(req.payload), String(req.routeParams?.id))
        return res.ok ? json({ ok: true }) : json({ ok: false, error: res.error }, 400)
      } catch (err) {
        req.payload.logger.error({ err }, 'Resend failed')
        return json({ ok: false, error: 'Order not found.' }, 404)
      }
    },
  },
  {
    path: '/accounting/export.csv',
    method: 'get',
    handler: async (req) => {
      const denied = requireAdmin(req)
      if (denied) return denied
      const url = new URL(req.url ?? 'http://x')
      const report = await accountingReport(req.payload, {
        from: url.searchParams.get('from'),
        to: url.searchParams.get('to'),
      })
      return new Response(accountingCsv(report), {
        headers: {
          'content-type': 'text/csv; charset=utf-8',
          'content-disposition': 'attachment; filename="cirque-accounts.csv"',
        },
      })
    },
  },
]
