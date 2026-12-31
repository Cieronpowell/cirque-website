// @vitest-environment node
import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import type { Order } from '@/payload-types'
import { codeForCard, findStampCard, rewardAtDoor, stampCardPath, stampsOf } from '@/lib/stamps/service'
import { newAccessToken, newOrderNumber, newTicketCode } from '@/lib/ticketing/codes'
import { sendTicketsEmail, startCheckout } from '@/lib/ticketing/service'

let payload: Payload
let doorToken = ''
const tag = `stamps${Date.now()}`
const nights: Array<{ id: number; tier: number }> = []

const switchStamps = (on: boolean) =>
  payload.updateGlobal({ slug: 'feature-flags', data: { enabled: on ? ['handStamps'] : [] } })
const setCard = (size: number, reward: string | null, promoPercent: number | null = null) =>
  payload.updateGlobal({ slug: 'ticketing-settings', data: { stampCard: { size, reward, promoPercent, promoTickets: 1 } } })
const codesOf = async (email: string) =>
  (await payload.find({ collection: 'promo-codes', where: { notes: { contains: email } }, sort: 'id', depth: 0 })).docs

/** A paid order for one of the nights, with valid tickets. */
async function buy(night: number, email: string, { tickets = 1, status = 'paid' as Order['status'] } = {}) {
  const { id: event, tier } = nights[night]
  const order = await payload.create({
    collection: 'orders',
    data: { orderNumber: newOrderNumber(), accessToken: newAccessToken(), status, event, buyerName: 'Sam Fan', buyerEmail: email },
  })
  const codes: string[] = []
  for (let i = 0; i < tickets; i++) {
    const code = newTicketCode()
    await payload.create({ collection: 'tickets', data: { code, event, tier, order: order.id, holderName: 'Sam Fan', status: 'valid' } })
    codes.push(code)
  }
  return { order, codes }
}

/** A scan at the door, through the real endpoint. */
async function scan(night: number, code: string) {
  const res = await handleEndpoints({
    config,
    request: new Request('http://localhost:3000/api/door/check-in', {
      method: 'POST',
      body: JSON.stringify({ code, eventId: nights[night].id }),
      headers: { 'content-type': 'application/json', Authorization: `JWT ${doorToken}` },
    }),
  })
  return (await res.json()) as { result: string; reward?: string }
}
const attend = async (night: number, email: string) => scan(night, (await buy(night, email)).codes[0])
const tokenOf = async (order: Order) => (await stampCardPath(order)).replace('/stamps/', '')

describe('hand stamps', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const login = { email: `door-${tag}@example.com`, password: 'a-long-pass-1' }
    await payload.create({ collection: 'users', data: { ...login, role: 'door' } })
    doorToken = (await payload.login({ collection: 'users', data: login })).token!
    for (let i = 0; i < 4; i++) {
      const event = await payload.create({
        collection: 'events',
        data: { title: `Night ${i} ${tag}`, date: new Date(Date.now() + i * 864e5).toISOString(), category: 'events', _status: 'published' },
      })
      const tier = await payload.create({ collection: 'ticket-tiers', data: { event: event.id, name: 'GA', price: 20, capacity: 50 } })
      nights.push({ id: event.id, tier: tier.id })
    }
  })
  beforeEach(async () => {
    await switchStamps(true)
    await setCard(3, 'free coat check')
  })
  afterAll(async () => {
    await switchStamps(false)
    await setCard(5, null, 50)
    await payload.delete({ collection: 'promo-codes', where: { notes: { contains: tag } } })
    const where = { event: { in: nights.map((n) => n.id) } }
    for (const collection of ['tickets', 'orders', 'ticket-tiers'] as const) await payload.delete({ collection, where })
    await payload.delete({ collection: 'events', where: { title: { contains: tag } } })
    await payload.delete({ collection: 'users', where: { email: { contains: tag } } })
  })

  it('gives one stamp a night, in the order they came, however many tickets were scanned', async () => {
    const email = `many-${tag}@example.com`
    const later = await buy(1, email, { tickets: 2 })
    await buy(2, email) // bought, never scanned
    const first = await buy(0, email)
    await scan(0, first.codes[0])
    for (const code of later.codes) await scan(1, code)
    expect((await stampsOf(payload, email)).map((s) => s.eventId)).toEqual([nights[0].id, nights[1].id])
  })

  it('counts every spelling of one inbox, and nobody else', async () => {
    await attend(0, `sam.${tag}@gmail.com`)
    await attend(1, `Sam${tag}+rave@googlemail.com`)
    await attend(2, `sam${tag}x@gmail.com`)
    await attend(2, `sam${tag}@example.com`)
    expect((await stampsOf(payload, `s.am${tag}@gmail.com`)).map((s) => s.eventId)).toEqual([nights[0].id, nights[1].id])
    // Dots matter everywhere but Gmail.
    expect(await stampsOf(payload, `sa.m${tag}@example.com`)).toEqual([])
  })

  it('takes a refunded night off, and does not link to a night that is no longer public', async () => {
    const email = `refund-${tag}@example.com`
    const { order, codes } = await buy(0, email)
    await scan(0, codes[0])
    await attend(3, email)
    await payload.update({ collection: 'events', id: nights[3].id, data: { _status: 'draft' } })
    const stamps = await stampsOf(payload, email)
    await payload.update({ collection: 'events', id: nights[3].id, data: { _status: 'published' } })
    expect(stamps.map((s) => Boolean(s.slug))).toEqual([true, false])
    await payload.update({ collection: 'orders', id: order.id, data: { status: 'refunded' } })
    expect((await stampsOf(payload, email)).map((s) => s.eventId)).toEqual([nights[3].id])
  })

  it('tells the door once, on the scan that fills the card', async () => {
    const email = `full-${tag}@example.com`
    expect(await attend(0, email)).not.toHaveProperty('reward')
    expect(await attend(1, email)).not.toHaveProperty('reward')
    const third = await buy(2, email, { tickets: 2 })
    const res = await scan(2, third.codes[0])
    expect(res).toMatchObject({ result: 'ok', reward: 'Sam Fan has filled a stamp card. Give them free coat check.' })
    // Not for the friend behind them, nor for the same ticket again, nor for the first stamp of the next card.
    expect(await scan(2, third.codes[1])).not.toHaveProperty('reward')
    expect(await scan(2, third.codes[0])).toMatchObject({ result: 'already' })
    expect(await scan(2, third.codes[0])).not.toHaveProperty('reward')
    expect(await attend(3, email)).not.toHaveProperty('reward')
  })

  it.each([
    ['the feature is off', () => switchStamps(false)],
    ['there is no reward', () => setCard(2, null)],
  ])('says nothing at the door when %s', async (why, change) => {
    await setCard(2, 'a drink')
    const email = `quiet-${why.length}-${tag}@example.com`
    await attend(0, email)
    await change()
    const res = await attend(1, email)
    expect(res.result).toBe('ok')
    expect(res).not.toHaveProperty('reward')
  })

  it('makes one code when a card is filled, emails it, and halves one ticket once', async () => {
    await setCard(2, null, 50)
    const email = `code-${tag}@example.com`
    const send = vi.spyOn(payload, 'sendEmail').mockResolvedValue(undefined as never)
    await attend(0, email)
    expect(await codesOf(email)).toHaveLength(0)
    const second = await buy(1, email, { tickets: 2 })
    const res = await scan(1, second.codes[0])
    expect(res.reward).toBe('Sam Fan has filled a stamp card. They get 50% off their next ticket: the code is in their email.')
    await scan(1, second.codes[1])
    const [saved, ...more] = await codesOf(email)
    expect(more).toEqual([])
    expect(saved).toMatchObject({ discountType: 'percent', amount: 50, maxTickets: 1, maxUses: 1, active: true })
    const mails = send.mock.calls.map(([m]) => m)
    send.mockRestore()
    expect(mails).toHaveLength(1)
    expect(mails[0].to).toBe(email)
    expect(mails[0].text).toContain(saved.code)

    // Opening the card finds the same code, however many times and whatever the setting says now.
    const promo = { percent: 50, tickets: 1 }
    const seen = await Promise.all([codeForCard(payload, email, 1, promo), codeForCard(payload, email, 1, { percent: 90, tickets: null }), codeForCard(payload, email, 1, null)])
    for (const s of seen) expect(s).toEqual({ code: saved.code, promo, used: false })

    // Three $20 tickets: one is half price. Then the code is spent.
    const deps = { payload, square: null, mode: 'fake' as const, siteUrl: 'http://localhost:3000' }
    const checkout = (who: string) =>
      startCheckout(deps, { eventId: nights[2].id, quantities: { [nights[2].tier]: 3 }, name: 'Sam', email: `${who}-${tag}@example.com`, acceptPolicy: true, promoCode: saved.code.toLowerCase() })
    const first = await checkout('spend')
    if (!first.ok) throw new Error(first.error)
    const where = { orderNumber: { equals: first.orderNumber } }
    const order = (await payload.find({ collection: 'orders', where })).docs[0]
    expect(order).toMatchObject({ subtotal: 60, discount: 10 })
    expect(await checkout('again')).toMatchObject({ ok: false, error: 'That code has been fully used.' })
    await payload.update({ collection: 'orders', id: order.id, data: { status: 'paid' } })
    expect((await codeForCard(payload, email, 1, promo))?.used).toBe(true)
  })

  it('makes only one code when it is asked for twice at once, and a different one for each card and person', async () => {
    const promo = { percent: 50, tickets: 1 }
    const email = `race-${tag}@example.com`
    const [a, b] = await Promise.all([codeForCard(payload, email, 1, promo), codeForCard(payload, email, 1, promo)])
    expect(a!.code).toBe(b!.code)
    expect(await codesOf(email)).toHaveLength(1)
    const others = [await codeForCard(payload, email, 2, promo), await codeForCard(payload, `x${email}`, 1, promo)]
    expect(new Set([a!.code, ...others.map((o) => o!.code)]).size).toBe(3)
    expect(await codeForCard(payload, email, 3, null)).toBeNull()
  })

  it('still tells the door, and keeps the code, when the email fails', async () => {
    await setCard(2, 'a drink', 50)
    const email = `nomail-${tag}@example.com`
    await attend(0, email)
    const send = vi.spyOn(payload, 'sendEmail').mockRejectedValue(new Error('Resend is down'))
    const res = await attend(1, email)
    send.mockRestore()
    expect(res.reward).toBe('Sam Fan has filled a stamp card. Give them a drink. They also get 50% off their next ticket: the code is on their stamp card.')
    expect(await codesOf(email)).toHaveLength(1)
  })

  it('still lets people in when the stamps cannot be read', async () => {
    const { docs } = await payload.find({ collection: 'tickets', where: { event: { equals: nights[0].id } }, limit: 1, depth: 0 })
    const broken = { ...payload, findGlobal: () => Promise.reject(new Error('down')), logger: { error: vi.fn() } } as unknown as Payload
    expect(await rewardAtDoor(broken, docs[0])).toBeNull()
  })

  it('opens a card only with its own link, and only while the feature is on', async () => {
    const mine = await buy(0, `mine-${tag}@example.com`)
    const other = await buy(0, `other-${tag}@example.com`)
    await scan(0, mine.codes[0])
    const token = await tokenOf(mine.order)
    expect((await findStampCard(payload, token))?.stamps).toHaveLength(1)
    expect(await findStampCard(payload, token.replace(/^\d+/, String(other.order.id)))).toBeNull()
    expect(await findStampCard(payload, `999999999-${'a'.repeat(32)}`)).toBeNull()
    // Fixing a mistyped email must not leave the wrong person with a link to the right one's nights.
    await payload.update({ collection: 'orders', id: mine.order.id, data: { buyerEmail: `fixed-${tag}@example.com` } })
    expect(await findStampCard(payload, token)).toBeNull()
    const theirs = await tokenOf(other.order)
    expect((await findStampCard(payload, theirs))?.stamps).toEqual([])
    await switchStamps(false)
    expect(await findStampCard(payload, theirs)).toBeNull()
  })

  it('puts the link in the ticket email while the feature is on', async () => {
    const { order } = await buy(0, `mail-${tag}@example.com`)
    const send = vi.spyOn(payload, 'sendEmail').mockResolvedValue(undefined as never)
    const deps = { payload, square: null, mode: 'fake' as const, siteUrl: 'http://localhost:3000' }
    await sendTicketsEmail(deps, order.id)
    await switchStamps(false)
    await sendTicketsEmail(deps, order.id)
    const [on, off] = send.mock.calls.map(([mail]) => String(mail.html))
    send.mockRestore()
    expect(on).toContain(`http://localhost:3000${await stampCardPath(order)}`)
    expect(off).not.toContain('/stamps/')
  })
})
