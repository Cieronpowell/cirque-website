// @vitest-environment node
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import type { Event, Order, TicketTier, User } from '@/payload-types'
import { cronToken } from '@/lib/cronAuth'
import { passOnEndpoints } from '@/lib/passOn/endpoints'
import { payFirstOwner, takePassedOnTicket } from '@/lib/passOn/transfer'
import {
  buyOfferedTicket,
  canJoinWaitlist,
  changePlace,
  findPlace,
  joinWaitlist,
  passedOnTickets,
  passOnByTicket,
  placeInLine,
  putUpTicket,
  runWaitlist,
  takeBackTicket,
  waitlistHourly,
} from '@/lib/passOn/waitlist'
import { accountingReport } from '@/lib/ticketing/accounting'
import {
  checkInTicket,
  completeOrder,
  eventTiers,
  findOrderByToken,
  orderTickets,
  payOrder,
  refundOrder,
  startCheckout,
  type TicketingDeps,
} from '@/lib/ticketing/service'
import { SquareError, type SquareClient } from '@/lib/ticketing/square'
import { squareTotals } from '../helpers/squareTotals'

let payload: Payload
let event: Event
let tier: TicketTier
let staff: User
let n = 0
const tag = `pass-${Date.now()}`
const HOUR = 3_600_000
const later = (hours: number) => () => new Date(Date.now() + hours * HOUR)

/** Square, refusing a second payment on one order and answering a repeated refund with the first one. */
function fakeSquare() {
  const refunds = new Map<string, { id: string; status: string }>()
  return {
    createOrder: vi.fn(async (i) => ({ squareOrderId: `SQ-${i.orderNumber}`, ...squareTotals(i) })),
    createPayment: vi.fn(async (i) => ({
      id: `PAY-${i.orderNumber}`,
      status: 'COMPLETED',
      order_id: i.squareOrderId,
      amount_money: { amount: i.amount, currency: 'CAD' },
      processing_fee: [{ amount_money: { amount: 114, currency: 'CAD' } }],
    })),
    getOrder: vi.fn(async () => ({ id: 'x' })),
    getPayment: vi.fn(),
    refundPayment: vi.fn(async (i: { idempotencyKey: string }) => {
      if (!refunds.has(i.idempotencyKey)) refunds.set(i.idempotencyKey, { id: `R-${i.idempotencyKey}`, status: 'PENDING' })
      return refunds.get(i.idempotencyKey)!
    }),
  }
}
let square: ReturnType<typeof fakeSquare>
const deps = (over: Partial<TicketingDeps> = {}): TicketingDeps => ({
  payload,
  square: square as unknown as SquareClient,
  mode: 'sandbox',
  siteUrl: 'https://cirque.test',
  ...over,
})

const emails = () => vi.mocked(payload.sendEmail).mock.calls.map(([m]) => m as { to: string; subject: string; text: string })
const emailsTo = (to: string) => emails().filter((m) => m.to === to)
const tokenIn = (text: string) => /waitlist\/([A-Z2-9]{32})/.exec(text)![1]
const newEmail = () => `${tag}-${n++}@example.com`

/** Buys tickets and pays for them, as a fan would. */
async function buy(quantity = 1, d = deps()): Promise<Order> {
  const held = await startCheckout(d, { eventId: event.id, quantities: { [tier.id]: quantity }, name: 'Sam Seller', email: newEmail(), acceptPolicy: true })
  if (!held.ok || held.next !== 'pay') throw new Error('expected a hold')
  expect(await payOrder(d, { token: held.token, sourceId: 'cnon:ok' })).toMatchObject({ ok: true })
  return (await findOrderByToken(payload, held.token))!
}
/** Joins the waitlist and returns the secret from the emailed link. */
async function join(name = 'Wendy Waiting', d = deps()) {
  const email = newEmail()
  expect(await joinWaitlist(d, { eventId: event.id, name, email })).toEqual({ ok: true })
  const token = tokenIn(emailsTo(email)[0].text)
  expect(await changePlace(d, token, 'join')).toEqual({ ok: true })
  return { email, token }
}
const place = async (token: string, d = deps()) => placeInLine(d, (await findPlace(payload, token))!)
const putUp = async (order: Order, d = deps()) => {
  const [ticket] = await orderTickets(payload, order.id)
  expect(await putUpTicket(d, { orderToken: order.accessToken, ticketId: ticket.id })).toEqual({ ok: true })
  return ticket
}
async function startPaying(token: string, d = deps()) {
  const res = await buyOfferedTicket(d, { token, acceptPolicy: true })
  if (!res.ok) throw new Error(res.error)
  return res
}
const offers = async () => (await payload.find({ collection: 'ticket-offers', where: { event: { equals: event.id } }, sort: 'id', depth: 0 })).docs
const orderById = (id: number) => payload.findByID({ collection: 'orders', id, depth: 0 })
const taken = async () => (await eventTiers(payload, event))[0].taken
const flag = (on: boolean) => payload.updateGlobal({ slug: 'feature-flags', data: { enabled: on ? ['waitlist'] : [] } })
const settings = (data: object) => payload.updateGlobal({ slug: 'ticketing-settings', data })

async function cleanup() {
  const { docs } = await payload.find({ collection: 'events', where: { title: { contains: tag } }, depth: 0 })
  for (const e of docs) {
    const where = { event: { equals: e.id } }
    await payload.delete({ collection: 'ticket-offers', where })
    await payload.delete({ collection: 'waitlist', where })
    await payload.delete({ collection: 'tickets', where })
    await payload.delete({ collection: 'orders', where })
    await payload.delete({ collection: 'ticket-tiers', where })
  }
  await payload.delete({ collection: 'events', where: { title: { contains: tag } } })
}

describe('waitlist and ticket pass-on', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    vi.spyOn(payload, 'sendEmail').mockResolvedValue(undefined as never)
    staff = await payload.create({ collection: 'users', data: { email: `door-${tag}@example.com`, password: 'pw-123456', role: 'door' } })
  })
  beforeEach(async () => {
    await cleanup()
    vi.mocked(payload.sendEmail).mockReset().mockResolvedValue(undefined as never)
    square = fakeSquare()
    await flag(true)
    await settings({ bookingFee: 0, holdMinutes: 10, maxTicketsPerOrder: 10, gst: { enabled: false, rate: 5 }, passOn: { cardFee: 'owner', offerHours: 12 } })
    event = await payload.create({
      collection: 'events',
      data: { title: `Night Circus ${tag}`, date: new Date(Date.now() + 10 * 24 * HOUR).toISOString(), category: 'club-nights', _status: 'published' },
    })
    tier = await payload.create({ collection: 'ticket-tiers', data: { event: event.id, name: 'Tier 1', price: 30, capacity: 2, sortOrder: 1 } })
  })
  afterAll(async () => {
    await cleanup()
    await payload.delete({ collection: 'users', where: { email: { contains: tag } } })
    await flag(false)
  })

  it('moves a ticket to the next person, pays the first owner back, and never sells an extra place', async () => {
    const seller = await buy(2)
    const { email, token } = await join()
    expect(await place(token)).toEqual({ state: 'waiting', ahead: 0 })

    const ticket = await putUp(seller)
    expect(emailsTo(email).map((m) => m.subject)).toEqual([`Confirm your place on the waitlist: ${event.title}`, `A ticket for ${event.title} is yours to buy`])
    expect(await place(token)).toMatchObject({ state: 'offered', tier: 'Tier 1', price: 3000, total: 3000 })
    // Nothing has changed for the first owner yet.
    expect(await orderTickets(payload, seller.id)).toHaveLength(2)
    expect(square.refundPayment).not.toHaveBeenCalled()

    const paying = await startPaying(token)
    expect(paying.total).toBe(3000)
    expect(await taken()).toBe(2)
    expect(await payOrder(deps(), { token: paying.token, sourceId: 'cnon:ok' })).toMatchObject({ ok: true })

    const bought = (await findOrderByToken(payload, paying.token))!
    const [theirs] = await orderTickets(payload, bought.id)
    expect(bought).toMatchObject({ status: 'paid', buyerEmail: email, total: 30 })
    expect(theirs).toMatchObject({ id: ticket.id, holderName: 'Wendy Waiting', status: 'valid' })
    expect(theirs.code).not.toBe(ticket.code)
    expect(await orderTickets(payload, seller.id)).toHaveLength(1)
    expect(await taken()).toBe(2)
    expect(await place(token)).toEqual({ state: 'bought' })

    // A $60 order with a $1.14 card fee: 57 cents of it is this ticket's.
    expect(square.refundPayment).toHaveBeenCalledTimes(1)
    expect(square.refundPayment).toHaveBeenCalledWith(expect.objectContaining({ paymentId: `PAY-${seller.orderNumber}`, amount: 2943 }))
    expect(await orderById(seller.id)).toMatchObject({ status: 'paid', refundedAmount: 29.43 })
    expect(await passedOnTickets(payload, seller.id)).toEqual([{ payback: 2943, sent: true }])
    expect(emailsTo(seller.buyerEmail).at(-1)!.text).toContain('$29.43 is on its way back to the card')
    expect(emailsTo(email).at(-1)!.subject).toContain('Your tickets')

    // At the door, the old code says why and the new one works.
    const scan = (code: string) => checkInTicket(payload, { code, eventId: event.id, user: staff })
    expect(await scan(ticket.code)).toEqual({ result: 'invalid', message: 'This ticket was passed on to someone else.' })
    expect(await scan(theirs.code)).toMatchObject({ result: 'ok' })
  })

  it('repeats safely when Square reports the same payment again', async () => {
    const seller = await buy(2)
    const { token } = await join()
    await putUp(seller)
    const paying = await startPaying(token)
    const { id } = (await findOrderByToken(payload, paying.token))!
    await Promise.all([1, 2, 3].map(() => completeOrder(deps(), id, { paymentId: 'P' })))
    const [ticket] = await orderTickets(payload, id)
    await completeOrder(deps(), id, { paymentId: 'P' })
    await payFirstOwner(deps(), (await offers())[0].id)
    expect((await orderTickets(payload, id)).map((t) => t.code)).toEqual([ticket.code])
    expect(await orderById(seller.id)).toMatchObject({ refundedAmount: 29.43 })
    expect(new Set(square.refundPayment.mock.calls.map(([i]) => i.idempotencyKey)).size).toBe(1)
    expect(emailsTo(seller.buyerEmail).filter((m) => m.subject.startsWith('Your ticket found'))).toHaveLength(1)
  })

  it('sends money back only for a ticket that has moved, and never again once it was sent or refused', async () => {
    const seller = await buy(2)
    const { token } = await join()
    await putUp(seller)
    const [offer] = await offers()
    await startPaying(token)
    const set = (data: object) => payload.update({ collection: 'ticket-offers', id: offer.id, data })
    await payFirstOwner(deps(), offer.id)
    // Moved by mistake but not sold; sold but not moved yet; already dealt with.
    await set({ movedAt: new Date().toISOString() })
    await payFirstOwner(deps(), offer.id)
    await set({ status: 'sold', movedAt: null })
    await payFirstOwner(deps(), offer.id)
    for (const paybackStatus of ['sent', 'failed']) {
      await set({ movedAt: new Date().toISOString(), paybackStatus })
      await payFirstOwner(deps(), offer.id)
    }
    expect(square.refundPayment).not.toHaveBeenCalled()
    // The same offer does pay once nothing stands in the way.
    await set({ paybackStatus: null })
    await payFirstOwner(deps(), offer.id)
    expect(square.refundPayment).toHaveBeenCalledTimes(1)
  })

  it("won't hand over a ticket from an offer that was withdrawn, whatever order it names", async () => {
    const seller = await buy(2)
    const { token } = await join()
    const ticket = await putUp(seller)
    const paying = await startPaying(token)
    const [offer] = await offers()
    await payload.update({ collection: 'ticket-offers', id: offer.id, data: { status: 'withdrawn' } })
    expect(await takePassedOnTicket(payload, (await findOrderByToken(payload, paying.token))!, new Date())).toBe(false)
    expect(await orderTickets(payload, seller.id)).toContainEqual(expect.objectContaining({ id: ticket.id, code: ticket.code }))
  })

  it('gives all of it back when the Cirque covers the fee, and closes an order with nothing left in it', async () => {
    await settings({ passOn: { cardFee: 'cirque', offerHours: 12 } })
    const seller = await buy(1)
    await buy(1)
    const { token } = await join()
    await putUp(seller)
    await payOrder(deps(), { token: (await startPaying(token)).token, sourceId: 'cnon:ok' })
    expect(square.refundPayment).toHaveBeenCalledWith(expect.objectContaining({ amount: 3000 }))
    expect(await orderById(seller.id)).toMatchObject({ status: 'refunded', refundedAmount: 30 })
    // Three sales and one refund, but only two people are coming.
    const { rows } = await accountingReport(payload, {})
    expect(rows.find((r) => r.eventId === String(event.id))).toMatchObject({ ticketsSold: 2, ticketSales: 9000, refunds: 3000 })
  })

  it('goes down the line in order, skipping people who run out of time or leave', async () => {
    const seller = await buy(2)
    const [first, second, third] = [await join('First'), await join('Second'), await join('Third')]
    expect(await place(third.token)).toEqual({ state: 'waiting', ahead: 2 })
    await putUp(seller)
    expect(await place(first.token)).toMatchObject({ state: 'offered' })
    expect(await place(second.token)).toEqual({ state: 'waiting', ahead: 0 })

    // Twelve hours pass.
    const next = deps({ now: later(12.1) })
    await waitlistHourly(next)
    expect(await place(first.token, next)).toEqual({ state: 'missed' })
    expect(await place(second.token, next)).toMatchObject({ state: 'offered' })
    expect(await buyOfferedTicket(next, { token: first.token, acceptPolicy: true })).toMatchObject({ ok: false, error: expect.stringContaining('next person') })

    expect(await changePlace(next, second.token, 'leave')).toEqual({ ok: true })
    expect(await place(second.token, next)).toEqual({ state: 'left' })
    expect(await place(third.token, next)).toMatchObject({ state: 'offered' })

    // The first one goes back to the end.
    expect(await changePlace(next, first.token, 'join')).toEqual({ ok: true })
    expect(await place(first.token, next)).toEqual({ state: 'waiting', ahead: 0 })
  })

  it('offers each ticket to one person when the line is worked twice at once', async () => {
    const seller = await buy(2)
    const people = [await join(), await join(), await join()]
    await flag(false)
    const tickets = await orderTickets(payload, seller.id)
    await flag(true)
    for (const t of tickets)
      await payload.create({
        collection: 'ticket-offers',
        data: { event: event.id, ticket: t.id, sellerOrder: seller.id, status: 'open', price: 30, payback: 29 },
        overrideAccess: true,
      })
    await Promise.all([runWaitlist(deps()), runWaitlist(deps()), runWaitlist(deps(), event.id)])
    await runWaitlist(deps())
    expect((await Promise.all(people.map((p) => place(p.token)))).map((p) => p.state)).toEqual(['offered', 'offered', 'waiting'])
    for (const p of people.slice(0, 2)) expect(emailsTo(p.email).filter((m) => m.subject.startsWith('A ticket for'))).toHaveLength(1)
  })

  it('refunds the buyer when the first owner walks in before the payment lands', async () => {
    const seller = await buy(2)
    const { email, token } = await join()
    const ticket = await putUp(seller)
    const paying = await startPaying(token)
    await checkInTicket(payload, { code: ticket.code, eventId: event.id, user: staff })

    await payOrder(deps(), { token: paying.token, sourceId: 'cnon:ok' })
    expect(await findOrderByToken(payload, paying.token)).toMatchObject({ status: 'refunded', refundedAmount: 30 })
    // Only the buyer's money went back, and all of it.
    expect(square.refundPayment.mock.calls.map(([i]) => i)).toEqual([expect.objectContaining({ paymentId: `PAY-${paying.orderNumber}`, amount: 3000 })])
    expect(emailsTo(email).at(-1)!.subject).toBe(`Sorry, that ticket has gone (${paying.orderNumber})`)
    expect(await orderTickets(payload, seller.id)).toHaveLength(2)
    // They keep their place.
    expect(await place(token)).toEqual({ state: 'waiting', ahead: 0 })
  })

  it('refunds a payment that lands after the ticket went to someone else', async () => {
    const seller = await buy(2)
    const [slow, quick] = [await join('Slow'), await join('Quick')]
    await putUp(seller)
    const paying = await startPaying(slow.token)
    const next = deps({ now: later(13) })
    await runWaitlist(next)
    const theirs = await startPaying(quick.token, next)
    await payOrder(next, { token: theirs.token, sourceId: 'cnon:ok' })

    const late = (await findOrderByToken(payload, paying.token))!
    await completeOrder(next, late.id, { paymentId: 'PAY-LATE' })
    expect(await orderById(late.id)).toMatchObject({ status: 'refunded' })
    expect(await findOrderByToken(payload, theirs.token)).toMatchObject({ status: 'paid' })
    expect(await taken()).toBe(2)
  })

  it('finishes a sale Square knows about before giving the ticket to the next person', async () => {
    const seller = await buy(2)
    const [paid, waiting] = [await join('Paid'), await join('Waiting')]
    await putUp(seller)
    const paying = await startPaying(paid.token)
    // The card was charged, but no message about it ever arrived.
    square.getOrder.mockResolvedValue({ id: 'x', tenders: [{ payment_id: 'PAY-X' }] } as never)
    square.getPayment.mockResolvedValue({ id: 'PAY-X', status: 'COMPLETED', order_id: `SQ-${paying.orderNumber}`, amount_money: { amount: 3000, currency: 'CAD' } })
    const next = deps({ now: later(13) })
    await runWaitlist(next)
    expect(await place(paid.token, next)).toEqual({ state: 'bought' })
    expect(await place(waiting.token, next)).toEqual({ state: 'waiting', ahead: 0 })
  })

  it('lets only the newest of two checkouts for one ticket have it', async () => {
    const seller = await buy(2)
    const { token } = await join()
    await putUp(seller)
    const first = await startPaying(token)
    const second = await startPaying(token)
    expect(await payOrder(deps(), { token: first.token, sourceId: 'cnon:ok' })).toMatchObject({ ok: false, startAgain: true })
    const old = (await findOrderByToken(payload, first.token))!
    expect(await takePassedOnTicket(payload, old, new Date())).toBe(false)
    expect(await payOrder(deps(), { token: second.token, sourceId: 'cnon:ok' })).toMatchObject({ ok: true })
    expect(await taken()).toBe(2)
  })

  it('gives someone who starts at the last minute the full time to pay', async () => {
    const seller = await buy(2)
    const { token } = await join()
    await putUp(seller)
    await startPaying(token, deps({ now: later(11.95) }))
    const after = deps({ now: later(12.05) })
    await runWaitlist(after)
    expect(await place(token, after)).toMatchObject({ state: 'offered' })
  })

  it('lets the first owner take it back until someone is paying', async () => {
    const seller = await buy(2)
    const { email, token } = await join()
    const ticket = await putUp(seller)
    const back = () => takeBackTicket(deps(), { orderToken: seller.accessToken, ticketId: ticket.id })
    const stateOf = async () => (await passOnByTicket(payload, seller, await orderTickets(payload, seller.id)))[ticket.id]?.state
    expect(await stateOf()).toBe('up')
    const paying = await startPaying(token)
    expect(await stateOf()).toBe('buying')
    expect(await back()).toMatchObject({ ok: false, error: expect.stringContaining('paying for this ticket right now') })

    await payload.update({ collection: 'orders', id: (await findOrderByToken(payload, paying.token))!.id, data: { expiresAt: new Date(Date.now() - 1000).toISOString() } })
    expect(await back()).toEqual({ ok: true })
    expect(await stateOf()).toBe('can')
    expect(await place(token)).toEqual({ state: 'waiting', ahead: 0 })
    expect(emailsTo(email).at(-1)!.subject).toBe(`That ticket for ${event.title} has gone`)
    // Putting it up again reaches the same person.
    await putUp(seller)
    expect(await place(token)).toMatchObject({ state: 'offered' })
  })

  it('puts a ticket up once however often the button is pressed', async () => {
    const seller = await buy(2)
    const [ticket] = await orderTickets(payload, seller.id)
    await Promise.all([1, 2, 3].map(() => putUpTicket(deps(), { orderToken: seller.accessToken, ticketId: ticket.id })))
    expect((await offers()).filter((o) => o.status !== 'withdrawn')).toHaveLength(1)
  })

  describe('what can be passed on', () => {
    const possible = async (order: Order, now = new Date()) => Object.keys(await passOnByTicket(payload, order, await orderTickets(payload, order.id), now)).length

    it('is only for a sold-out night, until an hour before it starts', async () => {
      const seller = await buy(1)
      expect(await possible(seller)).toBe(0)
      const [ticket] = await orderTickets(payload, seller.id)
      expect(await putUpTicket(deps(), { orderToken: seller.accessToken, ticketId: ticket.id })).toMatchObject({ ok: false })
      await buy(1)
      expect(await possible(seller)).toBe(1)
      expect(await possible(seller, later(10 * 24 - 0.5)())).toBe(0)
    })

    it("leaves out tickets that were free, used, partly refunded, or someone else's", async () => {
      const seller = await buy(2)
      const [a, b] = await orderTickets(payload, seller.id)
      await checkInTicket(payload, { code: a.code, eventId: event.id, user: staff })
      expect(Object.keys(await passOnByTicket(payload, seller, await orderTickets(payload, seller.id)))).toEqual([String(b.id)])
      expect(await passOnByTicket(payload, { ...seller, status: 'comp' }, [b])).toEqual({})
      expect(await passOnByTicket(payload, { ...seller, refundedAmount: 10 }, [b])).toEqual({})

      await payload.update({ collection: 'ticket-tiers', id: tier.id, data: { capacity: 3 } })
      const other = await buy(1)
      expect(await putUpTicket(deps(), { orderToken: other.accessToken, ticketId: b.id })).toMatchObject({ ok: false })
      expect(await offers()).toEqual([])
    })
  })

  it('stops offering a ticket whose order the team refunded', async () => {
    const seller = await buy(2)
    await putUp(seller)
    await refundOrder(deps(), seller.id, 'test')
    const { token } = await join().catch(() => ({ token: '' }))
    expect(token).toBe('') // Two places are free again, so there's no waitlist to join.
    await runWaitlist(deps())
    expect((await offers()).map((o) => o.status)).toEqual(['withdrawn'])
  })

  describe('when the money cannot go back', () => {
    const sell = async () => {
      const seller = await buy(2)
      const { token } = await join()
      await putUp(seller)
      const paying = await startPaying(token)
      return { seller, paying }
    }

    it('tries again hourly while Square is down, even with the feature off', async () => {
      const { seller, paying } = await sell()
      square.refundPayment.mockRejectedValueOnce(new SquareError('down', 503))
      expect(await payOrder(deps(), { token: paying.token, sourceId: 'cnon:ok' })).toMatchObject({ ok: true })
      expect(await findOrderByToken(payload, paying.token)).toMatchObject({ status: 'paid' })
      expect(await passedOnTickets(payload, seller.id)).toEqual([{ payback: 2943, sent: false }])
      await flag(false)
      await waitlistHourly(deps())
      expect(await passedOnTickets(payload, seller.id)).toEqual([{ payback: 2943, sent: true }])
      expect(await orderById(seller.id)).toMatchObject({ refundedAmount: 29.43 })
    })

    it.each([
      ['refuses', () => square.refundPayment.mockRejectedValueOnce(new SquareError('no', 400))],
      ['rejects it later', () => square.refundPayment.mockResolvedValueOnce({ id: 'R', status: 'REJECTED' })],
    ])('hands it to the team when Square %s', async (_, breakIt) => {
      await payload.updateGlobal({ slug: 'feature-flags', data: { enabled: ['waitlist', 'problemAlerts'] } })
      const { seller, paying } = await sell()
      breakIt()
      await payOrder(deps(), { token: paying.token, sourceId: 'cnon:ok' })
      const [offer] = await offers()
      expect(offer).toMatchObject({ status: 'sold', paybackStatus: 'failed' })
      expect(await orderById(seller.id)).toMatchObject({ refundedAmount: 0 })
      const { docs } = await payload.find({ collection: 'alerts', where: { key: { equals: `pass-on:${offer.id}` } } })
      expect(docs[0]).toMatchObject({ kind: 'refund', detail: expect.stringContaining('is owed 29.43 CAD') })
      await payload.delete({ collection: 'alerts', where: { id: { equals: docs[0].id } } })
      square.refundPayment.mockClear()
      await waitlistHourly(deps())
      expect(square.refundPayment).not.toHaveBeenCalled()
    })
  })

  describe('joining', () => {
    it('takes one place per person, whatever way they spell their email', async () => {
      await buy(2)
      const email = newEmail()
      const go = (address: string) => joinWaitlist(deps(), { eventId: event.id, name: 'Ada', email: address })
      expect(await go(email)).toEqual({ ok: true })
      expect(await go(email.toUpperCase().replace('@', '+2@'))).toEqual({ ok: true })
      for (let i = 0; i < 4; i++) await go(email)
      const { docs } = await payload.find({ collection: 'waitlist', where: { event: { equals: event.id } } })
      expect(docs).toHaveLength(1)
      // The link is only ever sent to the address that joined, a few times at most.
      expect(emails().filter((m) => m.subject.startsWith('Confirm your place')).map((m) => m.to)).toEqual([email, email, email])
    })

    it('says no when there are tickets left, the details are wrong, or the night is about to start', async () => {
      const go = (over: object = {}, d = deps()) => joinWaitlist(d, { eventId: event.id, name: 'Ada', email: newEmail(), ...over })
      expect(await go()).toMatchObject({ ok: false, error: expect.stringContaining('tickets on sale') })
      await buy(2)
      expect(await go({ name: ' ' })).toMatchObject({ ok: false, field: 'name' })
      expect(await go({ email: 'nope' })).toMatchObject({ ok: false, field: 'email' })
      expect(await go({ eventId: 'x' })).toMatchObject({ ok: false })
      expect(await go({}, deps({ now: later(10 * 24 - 0.5) }))).toMatchObject({ ok: false, error: expect.stringContaining('closed') })
      await payload.update({ collection: 'events', id: event.id, data: { _status: 'draft' } })
      expect(await go()).toMatchObject({ ok: false })
    })

    it('never offers a ticket to an address that was typed in but not confirmed', async () => {
      const seller = await buy(2)
      const typed = newEmail()
      const go = () => joinWaitlist(deps(), { eventId: event.id, name: 'Ada', email: typed })
      expect(await go()).toEqual({ ok: true })
      const token = tokenIn(emailsTo(typed)[0].text)
      expect(await place(token)).toEqual({ state: 'unconfirmed' })
      const real = await join('Real')
      // The unconfirmed one was first, but isn't in line.
      expect(await place(real.token)).toEqual({ state: 'waiting', ahead: 0 })
      await putUp(seller)
      expect(await place(real.token)).toMatchObject({ state: 'offered' })
      expect(emailsTo(typed)).toHaveLength(1)

      expect(await changePlace(deps(), token, 'join')).toEqual({ ok: true })
      expect(await place(token)).toEqual({ state: 'waiting', ahead: 0 })
      // Already in line: the form doesn't cost them their place.
      await go()
      expect(await place(token)).toEqual({ state: 'waiting', ahead: 0 })
      expect(emailsTo(typed).at(-1)!.subject).toBe(`You're on the waitlist: ${event.title}`)

      // Someone who left can't be put back by a stranger who knows their email.
      await changePlace(deps(), token, 'leave')
      await go()
      expect(await place(token)).toEqual({ state: 'unconfirmed' })
    })

    it('says so when the email fails, because they need the link', async () => {
      await buy(2)
      vi.mocked(payload.sendEmail).mockRejectedValueOnce(new Error('down'))
      expect(await joinWaitlist(deps(), { eventId: event.id, name: 'Ada', email: newEmail() })).toMatchObject({ ok: false, error: expect.stringContaining('try again') })
    })
  })

  it('asks for the policy to be accepted, and refuses a made-up link', async () => {
    const seller = await buy(2)
    const { token } = await join()
    await putUp(seller)
    expect(await buyOfferedTicket(deps(), { token, acceptPolicy: false })).toMatchObject({ ok: false, field: 'acceptPolicy' })
    for (const bad of ['', 'x', 'A'.repeat(32), null]) expect(await buyOfferedTicket(deps(), { token: bad, acceptPolicy: true })).toMatchObject({ ok: false })
  })

  it('does nothing while the feature is off', async () => {
    const seller = await buy(2)
    const { token } = await join()
    await flag(false)
    const [ticket] = await orderTickets(payload, seller.id)
    expect(await canJoinWaitlist(payload, event)).toBe(false)
    expect(await joinWaitlist(deps(), { eventId: event.id, name: 'Ada', email: newEmail() })).toMatchObject({ ok: false })
    expect(await passOnByTicket(payload, seller, [ticket])).toEqual({})
    expect(await putUpTicket(deps(), { orderToken: seller.accessToken, ticketId: ticket.id })).toMatchObject({ ok: false })
    await flag(true)
    await putUp(seller)
    await flag(false)
    expect(await buyOfferedTicket(deps(), { token, acceptPolicy: true })).toMatchObject({ ok: false })
  })

  it('still hands over a ticket that was being paid for when the feature was switched off', async () => {
    const seller = await buy(2)
    const { token } = await join()
    await putUp(seller)
    const paying = await startPaying(token)
    await flag(false)
    expect(await payOrder(deps(), { token: paying.token, sourceId: 'cnon:ok' })).toMatchObject({ ok: true })
    expect(await passedOnTickets(payload, seller.id)).toEqual([{ payback: 2943, sent: true }])
  })

  it('deletes names and emails 30 days after the night', async () => {
    await buy(2)
    await join()
    const count = async () => (await payload.count({ collection: 'waitlist', where: { event: { equals: event.id } } })).totalDocs
    await waitlistHourly(deps({ now: later(39 * 24) }))
    expect(await count()).toBe(1)
    await waitlistHourly(deps({ now: later(41 * 24) }))
    expect(await count()).toBe(0)
  })

  it('only runs the hourly job for the scheduler', async () => {
    const run = (authorization?: string) =>
      passOnEndpoints[0].handler({ payload, headers: new Headers(authorization ? { authorization } : {}) } as never) as Promise<Response>
    expect((await run()).status).toBe(401)
    expect((await run('Cron nope')).status).toBe(401)
    expect((await run(`Cron ${await cronToken(process.env.PAYLOAD_SECRET!)}`)).status).toBe(200)
  })

  it('keeps the lists to admins, and only while the feature is on', async () => {
    await buy(2)
    await join()
    const as = (collection: 'waitlist' | 'ticket-offers', user: unknown) => payload.find({ collection, overrideAccess: false, user: user as never })
    for (const collection of ['waitlist', 'ticket-offers'] as const) {
      await expect(as(collection, null)).rejects.toThrow()
      await expect(as(collection, staff)).rejects.toThrow()
    }
    const admin = { ...staff, role: 'admin' as const, collection: 'users' }
    const { docs } = await as('waitlist', admin)
    expect(docs.length).toBeGreaterThan(0)
    // The link is the person's own.
    expect(docs[0]).not.toHaveProperty('token')
    await flag(false)
    await expect(as('waitlist', admin)).rejects.toThrow()
  })
})
