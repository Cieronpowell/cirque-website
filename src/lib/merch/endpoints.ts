import type { Endpoint, PayloadRequest } from 'payload'

import { isFeatureOn } from '../featureFlags'
import { isAdminUser } from '../ticketing/access'
import { ticketingDeps } from '../ticketing/deps'
import { refundMerchOrder, sendMerchEmail, setHandover, swapSize } from './service'

type Outcome = { ok: true } | { ok: false; error: string }

/** An admin-only POST on one merch order. */
const orderAction = (name: string, run: (req: PayloadRequest, id: string, body: Record<string, unknown>) => Promise<Outcome>): Endpoint => ({
  path: `/merch-orders-admin/:id/${name}`,
  method: 'post',
  handler: async (req) => {
    if (!req.user) return Response.json({ ok: false, error: 'Please log in.' }, { status: 401 })
    if (!isAdminUser(req.user)) return Response.json({ ok: false, error: 'Admins only.' }, { status: 403 })
    if (!(await isFeatureOn(req.payload, 'merchShop'))) return Response.json({ ok: false, error: 'The merch shop is switched off.' }, { status: 403 })
    let body: unknown
    try {
      body = await req.json?.()
    } catch {
      body = null
    }
    try {
      const res = await run(req, String(req.routeParams?.id), body && typeof body === 'object' ? (body as Record<string, unknown>) : {})
      return Response.json(res.ok ? { ok: true } : { ok: false, error: res.error }, { status: res.ok ? 200 : 400 })
    } catch (err) {
      req.payload.logger.error({ err }, `Merch order ${name} failed`)
      return Response.json({ ok: false, error: 'That did not work. Please check the order and try again.' }, { status: 502 })
    }
  },
})

export const merchEndpoints: Endpoint[] = [
  orderAction('refund', (req, id, body) =>
    refundMerchOrder(ticketingDeps(req.payload), id, typeof body.reason === 'string' && body.reason.trim() ? body.reason.trim() : 'Merch refund'),
  ),
  orderAction('resend', (req, id) => sendMerchEmail(ticketingDeps(req.payload), id)),
  orderAction('size', (req, id, body) => swapSize(req.payload, id, String(body.item ?? ''), String(body.size ?? ''))),
  orderAction('handover', (req, id, body) => setHandover(req.payload, id, body.done !== false)),
]
