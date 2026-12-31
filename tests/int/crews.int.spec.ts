// @vitest-environment node
import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import type { Event, TicketTier } from '@/payload-types'
import { crewHeads, crewOfOrder, findCrew, joinCrew, startCrew } from '@/lib/crews/service'
import { findOrderByToken, payOrder, refundOrder, startCheckout, type TicketingDeps } from '@/lib/ticketing/service'

let payload: Payload
let deps: TicketingDeps
let night: Event
let otherNight: Event
const tiers = new Map<number, TicketTier>()
const tag = `crew-${Date.now()}`
let fan = 0

const switchCrews = (on: boolean) => payload.updateGlobal({ slug: 'feature-flags', data: { enabled: on ? ['crews'] : [] } })

async function makeEvent(title: string, date = new Date(Date.now() + 864e5)) {
  const event = await payload.create({
    collection: 'events',
    data: { title: `${title} ${tag}`, date: date.toISOString(), category: 'events', _status: 'published' },
  })
  tiers.set(event.id, await payload.create({ collection: 'ticket-tiers', data: { event: event.id, name: tag, price: 20, capacity: 50 } }))
  return event
}

/** Holds tickets the way the event page does, and pays unless told not to. Returns the order's token. */
async function buy(event: Event, quantity = 1, crew: { crewCode?: unknown; crewName?: unknown } = {}, pay = true) {
  const res = await startCheckout(deps, {
    eventId: event.id,
    quantities: { [tiers.get(event.id)!.id]: quantity },
    name: 'Ada Lovelace',
    email: `${tag}-${fan++}@example.com`,
    acceptPolicy: true,
    ...crew,
  })
  if (!res.ok || res.next !== 'pay') throw new Error(JSON.stringify(res))
  if (pay) expect(await payOrder(deps, { token: res.token, sourceId: 'fake-ok' })).toMatchObject({ ok: true })
  return res.token
}
const orderOf = async (token: string) => (await findOrderByToken(payload, token))!
const crewOf = async (token: string) => crewOfOrder(payload, await orderOf(token))

describe('crews', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    payload.sendEmail = async () => undefined
    deps = { payload, square: null, mode: 'fake', siteUrl: 'https://cirque.test' }
    await switchCrews(true)
    night = await makeEvent('Night')
    otherNight = await makeEvent('Other')
  })
  afterAll(async () => {
    await switchCrews(false)
    const { docs } = await payload.find({ collection: 'events', where: { title: { contains: tag } }, depth: 0 })
    const event = { in: docs.map((e) => e.id) }
    await payload.delete({ collection: 'tickets', where: { event } })
    await payload.update({ collection: 'orders', where: { event }, data: { crew: null } })
    await payload.delete({ collection: 'crews', where: { event } })
    await payload.delete({ collection: 'orders', where: { event } })
    await payload.delete({ collection: 'ticket-tiers', where: { event } })
    await payload.delete({ collection: 'events', where: { id: event } })
  })

  it('counts every ticket bought through the link, and nobody who has not paid', async () => {
    const first = await buy(night, 2)
    expect(await crewOf(first)).toBeNull()
    expect(await startCrew(payload, first, { name: '  Chalet   14 ', memberName: 'Maya' })).toEqual({ ok: true })
    const crew = (await crewOf(first))!
    expect(crew).toMatchObject({ name: 'Chalet 14', startedIt: true, heads: ['Maya', null] })

    await buy(night, 1, { crewCode: crew.code, crewName: 'Not paying' }, false)
    const friend = await buy(night, 1, { crewCode: crew.code, crewName: '  Jo\n' })
    const shy = await buy(night, 1, { crewCode: crew.code, crewName: '' })
    expect((await crewOf(first))!.heads).toEqual(['Maya', null, 'Jo', null])
    expect(await crewOf(shy)).toMatchObject({ startedIt: false, code: crew.code })

    // A refund takes them off the pyramid.
    await refundOrder(deps, (await orderOf(friend)).id, 'test')
    expect((await crewOf(first))!.heads).toEqual(['Maya', null, null])
  })

  it('lets someone who already bought join, once, for the same event only', async () => {
    const starter = await buy(night)
    await startCrew(payload, starter, { name: 'Late crew', memberName: '' })
    const { code } = (await crewOf(starter))!
    const late = await buy(night)
    const elsewhere = await buy(otherNight)
    expect(await joinCrew(payload, elsewhere, { link: code, memberName: '' })).toMatchObject({ ok: false, error: expect.stringContaining('not this event') })
    expect(await joinCrew(payload, late, { link: 'https://x.test/crew/ZZZZZZZZZZ', memberName: '' })).toMatchObject({ ok: false })
    expect(await joinCrew(payload, late, { link: `https://x.test/crew/${code}`, memberName: 'Sam' })).toEqual({ ok: true })
    expect((await crewOf(late))!.heads).toEqual([null, 'Sam'])
    expect(await startCrew(payload, late, { name: 'Another', memberName: '' })).toMatchObject({ ok: false, error: expect.stringContaining('already in a crew') })
  })

  it('makes one crew when the button is tapped twice', async () => {
    const token = await buy(night)
    const name = `Twice ${tag}`.slice(0, 24)
    await Promise.all([1, 2].map(() => startCrew(payload, token, { name, memberName: '' })))
    const { totalDocs } = await payload.count({ collection: 'crews', where: { name: { equals: name } } })
    expect(totalDocs).toBe(1)
    expect((await crewOf(token))!.heads).toEqual([null])
  })

  it('says so when another crew got there first, but not when the same button is tapped twice', async () => {
    const [a, b] = [await buy(night), await buy(night)]
    for (const [token, name] of [[a, 'First'], [b, 'Second']]) await startCrew(payload, token, { name, memberName: '' })
    const [first, second] = [(await crewOf(a))!.code, (await crewOf(b))!.code]
    const join = (token: string, link: string) => joinCrew(payload, token, { link, memberName: '' })
    const torn = await buy(night)
    const results = await Promise.all([join(torn, first), join(torn, second)])
    const winner = (await crewOf(torn))!.code
    expect(results[winner === first ? 0 : 1]).toEqual({ ok: true })
    expect(results[winner === first ? 1 : 0]).toMatchObject({ ok: false, error: expect.stringContaining('already in a crew') })
  })

  it('puts free tickets in the order they were given out', async () => {
    const starter = await buy(night)
    await startCrew(payload, starter, { name: 'Guests', memberName: 'Paid' })
    const { crew } = await orderOf(starter)
    const free = await buy(night, 1, { crewCode: (await crewOf(starter))!.code, crewName: 'Free' })
    await payload.update({ collection: 'orders', id: (await orderOf(free)).id, data: { status: 'comp', paidAt: null }, overrideAccess: true })
    expect(await crewHeads(payload, typeof crew === 'object' ? crew!.id : crew!)).toEqual(['Paid', 'Free'])
  })

  it('needs a name, tickets, and an event that is still on', async () => {
    expect(await startCrew(payload, await buy(night), { name: ' \u200b ', memberName: '' })).toMatchObject({ ok: false, error: 'Give your crew a name.' })
    expect(await startCrew(payload, await buy(night, 1, {}, false), { name: 'A', memberName: '' })).toMatchObject({ ok: false })
    expect(await startCrew(payload, 'nope', { name: 'A', memberName: '' })).toMatchObject({ ok: false })
    const token = await buy(night)
    const finished = await makeEvent('Finished')
    const past = await buy(finished)
    await payload.update({ collection: 'events', id: finished.id, data: { date: new Date(Date.now() - 2 * 864e5).toISOString() } })
    expect(await startCrew(payload, past, { name: 'A', memberName: '' })).toMatchObject({ ok: false, error: 'This event has finished.' })
    expect(await startCrew(payload, token, { name: 'A', memberName: '' })).toEqual({ ok: true })
  })

  it("never stops a sale over a crew that doesn't fit", async () => {
    const starter = await buy(night)
    await startCrew(payload, starter, { name: 'Fits', memberName: '' })
    const { code } = (await crewOf(starter))!
    for (const [event, crewCode] of [[otherNight, code], [night, 'ZZZZZZZZZZ'], [night, { evil: true }]] as const) {
      expect((await orderOf(await buy(event, 1, { crewCode, crewName: 'X' }))).crew ?? null).toBeNull()
    }
  })

  it('does nothing while switched off, but keeps the crews for later', async () => {
    const starter = await buy(night)
    await startCrew(payload, starter, { name: 'Paused', memberName: '' })
    const { code } = (await crewOf(starter))!
    const { id } = (await findCrew(payload, code))!
    await switchCrews(false)
    try {
      expect(await findCrew(payload, code)).toBeNull()
      expect((await orderOf(await buy(night, 1, { crewCode: code }))).crew ?? null).toBeNull()
      expect(await startCrew(payload, await buy(night), { name: 'A', memberName: '' })).toMatchObject({ ok: false })
    } finally {
      await switchCrews(true)
    }
    expect(await crewHeads(payload, id)).toHaveLength(1)
  })

  it("hides a draft event's crews, and never lists crews to the public", async () => {
    const hidden = await makeEvent('Hidden')
    const token = await buy(hidden)
    await startCrew(payload, token, { name: 'Hidden', memberName: '' })
    const { code } = (await crewOf(token))!
    await payload.update({ collection: 'events', id: hidden.id, data: { _status: 'draft' } })
    expect(await findCrew(payload, code)).toBeNull()
    const res = await handleEndpoints({ config, request: new Request('http://localhost:3000/api/crews') })
    expect(res.status).toBe(403)
  })
})
