// @vitest-environment node
import { createHmac } from 'node:crypto'
import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import type { Event, TicketTier } from '@/payload-types'
import { loadHomeData } from '@/lib/admin/homeData'
import { QUIET_MS, raiseAlert, sendWaitingAlerts } from '@/lib/alerts'
import { findMissedEmails } from '@/lib/alerts/missedEmails'
import { cronToken } from '@/lib/cronAuth'
import { SquareError, type SquareClient } from '@/lib/ticketing/square'
import { completeOrder, handleSquareWebhook, payOrder, sendTicketsEmail, startCheckout, type TicketingDeps } from '@/lib/ticketing/service'
import { squareTotals } from '../helpers/squareTotals'

let payload: Payload
let event: Event
let tier: TicketTier
const tag = `alert-${Date.now()}`
const inbox = `owner-${tag}@example.com`
const siteUrl = 'http://localhost:3000'
const cloudflare = { send: vi.fn() }
const env = { ...process.env }

const switchAlerts = (on: boolean) => payload.updateGlobal({ slug: 'feature-flags', data: { enabled: on ? ['problemAlerts'] : [] } })
const setInbox = (email: string | null) => payload.updateGlobal({ slug: 'alert-settings', data: { email } })
const alerts = async () => (await payload.find({ collection: 'alerts', sort: 'id', pagination: false })).docs
const cloudflareMail = () => cloudflare.send.mock.calls.map((c) => c[0] as { to: string; subject: string; text: string })
const resendMail = () => vi.mocked(payload.sendEmail).mock.calls.map((c) => c[0] as { to: string; subject: string })

const square = (over: Partial<Record<keyof SquareClient, unknown>> = {}) =>
  ({
    createOrder: vi.fn(async (input) => ({ squareOrderId: `SQ-${input.orderNumber}`, ...squareTotals(input) })),
    createPayment: vi.fn(),
    refundPayment: vi.fn(async () => ({ id: 'R1', status: 'PENDING' })),
    ...over,
  }) as unknown as SquareClient
const deps = (over: Partial<TicketingDeps> = {}): TicketingDeps => ({ payload, square: square(), mode: 'sandbox', siteUrl, ...over })

let fan = 0
async function hold(d = deps()) {
  const email = `${tag}-${fan++}@example.com`
  const res = await startCheckout(d, { name: 'Ada', email, acceptPolicy: true, eventId: event.id, quantities: { [tier.id]: 1 } })
  if (!res.ok || res.next !== 'pay') throw new Error('no hold')
  const order = (await payload.find({ collection: 'orders', where: { orderNumber: { equals: res.orderNumber } } })).docs[0]
  return { token: res.token, order, email }
}

const api = async (path: string, init: RequestInit = {}) =>
  handleEndpoints({ config, request: new Request(`http://localhost:3000/api${path}`, init) })

async function cleanup() {
  await payload.delete({ collection: 'alerts', where: { id: { exists: true } } })
  const { docs } = await payload.find({ collection: 'events', where: { title: { contains: tag } }, depth: 0 })
  for (const e of docs) {
    await payload.delete({ collection: 'tickets', where: { event: { equals: e.id } } })
    await payload.delete({ collection: 'orders', where: { event: { equals: e.id } } })
    await payload.delete({ collection: 'ticket-tiers', where: { event: { equals: e.id } } })
  }
  await payload.delete({ collection: 'events', where: { title: { contains: tag } } })
  await payload.delete({ collection: 'users', where: { email: { contains: tag } } })
}

describe('problem alerts', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    vi.spyOn(payload, 'sendEmail').mockResolvedValue(undefined as never)
    process.env.EMAIL_FROM = 'tickets@cirquewhis.com'
    payload.config.custom = { ...payload.config.custom, alertMailer: cloudflare }
    await cleanup()
    event = await payload.create({
      collection: 'events',
      data: { title: `Night ${tag}`, date: new Date(Date.now() + 864e6).toISOString(), category: 'club-nights', _status: 'published' },
    })
    tier = await payload.create({ collection: 'ticket-tiers', data: { event: event.id, name: 'GA', price: 25, capacity: 100 } })
  })
  beforeEach(async () => {
    await payload.delete({ collection: 'alerts', where: { id: { exists: true } } })
    await payload.delete({ collection: 'tickets', where: { event: { equals: event.id } } })
    await payload.delete({ collection: 'orders', where: { event: { equals: event.id } } })
    await switchAlerts(true)
    await setInbox(inbox)
    cloudflare.send.mockReset().mockResolvedValue({ messageId: 'x' })
    vi.mocked(payload.sendEmail).mockReset().mockResolvedValue(undefined as never)
  })
  afterAll(async () => {
    process.env = env
    delete payload.config.custom?.alertMailer
    await setInbox(null)
    await switchAlerts(false)
    await cleanup()
  })

  it('tells the owner when a ticket email fails, without using the service that failed', async () => {
    vi.mocked(payload.sendEmail).mockRejectedValue(new Error('429 daily_quota_exceeded'))
    const { order, email } = await hold()
    await completeOrder(deps(), order.id, { paymentId: 'P1' })

    const [alert, ...rest] = await alerts()
    expect(rest).toHaveLength(0)
    expect(alert).toMatchObject({ kind: 'email', status: 'open', count: 1, link: `/admin/collections/orders/${order.id}` })
    expect(alert.emailedAt).toBeTruthy()
    expect(cloudflareMail()).toHaveLength(1)
    expect(cloudflareMail()[0]).toMatchObject({ to: inbox, subject: `Site problem: Order ${order.orderNumber}: the ticket email failed` })
    expect(cloudflareMail()[0].text).toContain(email)
    expect(cloudflareMail()[0].text).toContain('daily_quota_exceeded')

    expect((await loadHomeData(payload)).needsYou[0]).toMatchObject({ kind: 'Problem', href: `/admin/collections/alerts/${alert.id}` })

    // Sending the tickets again closes it.
    vi.mocked(payload.sendEmail).mockResolvedValue(undefined as never)
    expect(await sendTicketsEmail(deps(), order.id)).toEqual({ ok: true })
    expect((await alerts())[0].status).toBe('fixed')
    expect((await loadHomeData(payload)).needsYou.filter((n) => n.kind === 'Problem')).toHaveLength(0)
  })

  it('stays silent while the feature is off, and the sale still goes through', async () => {
    await switchAlerts(false)
    vi.mocked(payload.sendEmail).mockRejectedValue(new Error('down'))
    const { order } = await hold()
    await completeOrder(deps(), order.id, { paymentId: 'P1' })
    expect((await payload.findByID({ collection: 'orders', id: order.id })).status).toBe('paid')
    expect(await alerts()).toHaveLength(0)
    expect(cloudflare.send).not.toHaveBeenCalled()
  })

  it('never breaks a sale, even when the alert itself cannot be saved', async () => {
    vi.mocked(payload.sendEmail).mockRejectedValue(new Error('down'))
    const { order } = await hold()
    const create = vi.spyOn(payload, 'create').mockRejectedValue(new Error('database is locked'))
    await expect(completeOrder(deps(), order.id, { paymentId: 'P1' })).resolves.toMatchObject({ status: 'paid' })
    create.mockRestore()
  })

  it('counts a repeat, and saves a burst for one hourly email', async () => {
    const raise = (key: string, now?: Date) => raiseAlert(payload, { kind: 'email', key, title: `Broken ${key}` }, now)
    await raise('a')
    await raise('a')
    await raise('b')
    await raise('c')
    await raiseAlert(payload, { kind: 'refund', key: 'r', title: 'Refund' }) // another kind isn't held back
    expect((await alerts()).map((a) => [a.key, a.count])).toEqual([['a', 2], ['b', 1], ['c', 1], ['r', 1]])
    expect(cloudflareMail().map((m) => m.subject)).toEqual(['Site problem: Broken a', 'Site problem: Refund'])

    expect(await sendWaitingAlerts(payload)).toBe(2)
    expect(cloudflareMail().at(-1)!.subject).toBe('2 problems on the Cirque site')
    expect(await sendWaitingAlerts(payload)).toBe(0)

    await raise('d', new Date(Date.now() + QUIET_MS + 60_000))
    expect(cloudflareMail().at(-1)!.subject).toBe('Site problem: Broken d')
  })

  it('opens a new alert when a fixed problem comes back', async () => {
    await raiseAlert(payload, { kind: 'job', key: 'again', title: 'Again' })
    await payload.update({ collection: 'alerts', where: { key: { equals: 'again' } }, data: { status: 'fixed' } })
    await raiseAlert(payload, { kind: 'job', key: 'again', title: 'Again' })
    expect((await alerts()).map((a) => a.status)).toEqual(['fixed', 'open'])
  })

  it('falls back to Resend, and tries again next hour if both are down', async () => {
    cloudflare.send.mockRejectedValue(new Error('E_RECIPIENT_NOT_ALLOWED'))
    await raiseAlert(payload, { kind: 'job', key: 'one', title: 'One' })
    expect(resendMail()).toMatchObject([{ to: inbox, subject: 'Site problem: One' }])

    vi.mocked(payload.sendEmail).mockRejectedValue(new Error('down'))
    await raiseAlert(payload, { kind: 'refund', key: 'two', title: 'Two' })
    expect((await alerts())[1].emailedAt).toBeFalsy()
    expect(await sendWaitingAlerts(payload)).toBe(0)
    cloudflare.send.mockResolvedValue({ messageId: 'x' })
    expect(await sendWaitingAlerts(payload)).toBe(1)
  })

  it('only shows problems on Home when no inbox is set', async () => {
    await setInbox(null)
    await raiseAlert(payload, { kind: 'job', key: 'quiet', title: 'Quiet' })
    expect(await alerts()).toHaveLength(1)
    expect(cloudflare.send).not.toHaveBeenCalled()
    expect(payload.sendEmail).not.toHaveBeenCalled()
  })

  it('finds a paid order whose email was never tried, once', async () => {
    const { order } = await hold()
    const paid = (minutesAgo: number) =>
      payload.update({ collection: 'orders', id: order.id, data: { status: 'paid', paidAt: new Date(Date.now() - minutesAgo * 60_000).toISOString() } })
    await paid(2)
    await findMissedEmails(payload)
    expect(await alerts()).toHaveLength(0) // still finishing
    await paid(30)
    await findMissedEmails(payload)
    expect((await alerts()).map((a) => a.title)).toEqual([`Order ${order.orderNumber}: the tickets email was never sent`])

    // Marked as fixed by hand (say, they were phoned), it stays that way.
    await payload.update({ collection: 'alerts', where: { id: { exists: true } }, data: { status: 'fixed' } })
    await findMissedEmails(payload)
    expect(await alerts()).toHaveLength(1)
  })

  describe('payments, refunds and Square', () => {
    it('raises Square being down, but not a declined card', async () => {
      const pay = async (err: Error) => {
        const { token } = await hold()
        return payOrder(deps({ square: square({ createPayment: vi.fn().mockRejectedValue(err) }) }), { token, sourceId: 'cnon:x' })
      }
      expect(await pay(new SquareError('declined', 402, [{ code: 'CARD_DECLINED' }]))).toMatchObject({ ok: false })
      expect(await alerts()).toHaveLength(0)
      expect(await pay(new SquareError('unavailable', 503))).toMatchObject({ ok: false })
      expect(await pay(new TypeError('fetch failed'))).toMatchObject({ ok: false })
      expect(await alerts()).toMatchObject([{ key: 'card-payments', count: 2 }])
    })

    it('raises a checkout Square refuses to start', async () => {
      const d = deps({ square: square({ createOrder: vi.fn().mockRejectedValue(new SquareError('bad token', 401)) }) })
      await expect(hold(d)).rejects.toThrow()
      expect(await alerts()).toMatchObject([{ key: 'square-checkout', kind: 'payment' }])
    })

    it('raises a payment that is too small', async () => {
      const { token, order } = await hold()
      const createPayment = vi.fn(async (input) => ({ id: 'P9', status: 'COMPLETED', order_id: input.squareOrderId, amount_money: { amount: 100, currency: 'CAD' } }))
      await payOrder(deps({ square: square({ createPayment }) }), { token, sourceId: 'cnon:x' })
      expect(await alerts()).toMatchObject([{ key: `payment-short:${order.orderNumber}`, link: `/admin/collections/orders/${order.id}` }])
    })

    it('raises an automatic refund that fails, once however often Square reports it', async () => {
      await payload.update({ collection: 'ticket-tiers', id: tier.id, data: { capacity: 1 } })
      const { order: late } = await hold()
      const later = { now: () => new Date(Date.now() + 60 * 60_000) }
      const { order: quick } = await hold(deps(later))
      await completeOrder(deps(later), quick.id, { paymentId: 'QUICK' })
      await completeOrder(deps({ ...later, square: square({ refundPayment: vi.fn().mockRejectedValue(new Error('no funds')) }) }), late.id, { paymentId: 'LATE' })
      await payload.update({ collection: 'ticket-tiers', id: tier.id, data: { capacity: 100 } })
      expect(await alerts()).toMatchObject([{ key: `refund:${late.orderNumber}`, kind: 'refund', count: 1 }])

      const url = `${siteUrl}/api/square/webhook`
      const body = JSON.stringify({ type: 'refund.updated', data: { object: { refund: { id: 'R2', status: 'REJECTED', payment_id: 'LATE' } } } })
      const signature = createHmac('sha256', 'k').update(url + body).digest('base64')
      await handleSquareWebhook(deps(), { body, signature, signatureKey: 'k', notificationUrl: url })
      expect(await alerts()).toMatchObject([{ count: 2 }])
    })

    it('raises Square messages it refuses or trips over, and asks Square to send those again', async () => {
      const key = 'webhook-key'
      Object.assign(process.env, { SQUARE_WEBHOOK_SIGNATURE_KEY: key, SITE_URL: siteUrl })
      delete process.env.SQUARE_WEBHOOK_URL
      const url = `${siteUrl}/api/square/webhook`
      const send = (body: string, signature = createHmac('sha256', key).update(url + body).digest('base64')) =>
        api('/square/webhook', { method: 'POST', body, headers: { 'x-square-hmacsha256-signature': signature } })

      expect((await send('{}', 'wrong')).status).toBe(401)
      expect((await send('{}', 'wrong')).status).toBe(401)
      // The second one within a minute isn't even counted.
      expect(await alerts()).toMatchObject([{ key: 'webhook-refused', count: 1 }])

      // Signed properly but unreadable: the key is fine, so don't blame it.
      expect((await send('not json')).status).toBe(400)
      expect(await alerts()).toHaveLength(1)

      const { order } = await hold()
      const body = JSON.stringify({
        type: 'payment.updated',
        data: { object: { payment: { id: 'P', status: 'COMPLETED', order_id: `SQ-${order.orderNumber}`, amount_money: { amount: 9e6, currency: 'CAD' } } } },
      })
      const broken = vi.spyOn(payload, 'findByID').mockRejectedValue(new Error('D1 is down'))
      const res = await send(body)
      broken.mockRestore()
      expect(res.status).toBe(500)
      expect((await alerts()).map((a) => a.key)).toEqual(['webhook-refused', 'webhook-error'])
    })
  })

  describe('hourly job', () => {
    const run = async (path: string, authorization?: string) => api(path, { method: 'POST', headers: authorization ? { authorization } : {} })
    const token = async () => `Cron ${await cronToken(process.env.PAYLOAD_SECRET!)}`

    it('needs the job token, sends what is waiting, and does nothing while off', async () => {
      expect((await run('/cron/alerts')).status).toBe(401)
      expect((await run('/cron/alerts', 'Cron nope')).status).toBe(401)
      await setInbox(null)
      await raiseAlert(payload, { kind: 'job', key: 'waiting', title: 'Waiting' })
      await setInbox(inbox)
      await switchAlerts(false)
      expect(await (await run('/cron/alerts', await token())).json()).toEqual({ ok: true, emailed: 0 })
      expect(cloudflare.send).not.toHaveBeenCalled()
      await switchAlerts(true)
      expect(await (await run('/cron/alerts', await token())).json()).toEqual({ ok: true, emailed: 1 })
    })

    it('raises the gallery job failing', async () => {
      const real = payload.find.bind(payload)
      const find = vi.spyOn(payload, 'find').mockImplementation(((args: { collection: string }) =>
        args.collection === 'events' ? Promise.reject(new Error('no such table')) : real(args as never)) as never)
      const res = await run('/cron/galleries', await token())
      find.mockRestore()
      expect(res.status).toBe(500)
      expect(await alerts()).toMatchObject([{ key: 'gallery-job', kind: 'job' }])
    })

    it('raises one gallery that cannot be made', async () => {
      const past = await payload.create({
        collection: 'events',
        data: { title: `Past ${tag}`, date: new Date(Date.now() - 864e5).toISOString(), category: 'club-nights', _status: 'published' },
      })
      await payload.delete({ collection: 'galleries', where: { event: { equals: past.id } } })
      const real = payload.create.bind(payload)
      const create = vi.spyOn(payload, 'create').mockImplementation(((args: { collection: string }) =>
        args.collection === 'galleries' ? Promise.reject(new Error('nope')) : real(args as never)) as never)
      const res = await run('/cron/galleries', await token())
      create.mockRestore()
      expect(res.status).toBe(200)
      expect((await alerts()).map((a) => a.key)).toContain(`gallery:${past.id}`)
    })
  })

  it('is for admins only, and only while switched on', async () => {
    await raiseAlert(payload, { kind: 'job', key: 'private', title: 'Private' })
    const login = async (role: 'admin' | 'door') => {
      const data = { email: `${role}-${tag}@example.com`, password: 'a-long-pass-1' }
      await payload.create({ collection: 'users', data: { ...data, role } })
      return { headers: { Authorization: `JWT ${(await payload.login({ collection: 'users', data })).token}` } }
    }
    const [admin, door] = [await login('admin'), await login('door')]
    for (const path of ['/alerts', '/globals/alert-settings']) {
      expect((await api(path)).status, path).toBe(403)
      expect((await api(path, door)).status, path).toBe(403)
      expect((await api(path, admin)).status, path).toBe(200)
    }
    await switchAlerts(false)
    for (const path of ['/alerts', '/globals/alert-settings']) expect((await api(path, admin)).status, path).toBe(403)
  })
})
