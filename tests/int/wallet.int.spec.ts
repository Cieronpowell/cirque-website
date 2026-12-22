// @vitest-environment node
import { strFromU8, unzipSync } from 'fflate'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { GET } from '@/app/(frontend)/tickets/wallet/[code]/route'
import config from '@/payload.config'
import type { Event, Ticket } from '@/payload-types'
import { findOrderByToken, orderTickets, payOrder, refundOrder, sendTicketsEmail, startCheckout, type TicketingDeps } from '@/lib/ticketing/service'
import { loadSigner, type WalletSigner } from '@/lib/wallet/signer'
import { walletPassFor } from '@/lib/wallet/ticket'
import { TEST_PASS_TYPE_ID, TEST_TEAM_ID, testWalletEnv } from '../helpers/walletCert'

const tag = `wallet-${Date.now()}`
let payload: Payload
let signer: WalletSigner
let event: Event
let tickets: Ticket[]
let orderId: number
let deps: TicketingDeps

async function cleanup() {
  const { docs } = await payload.find({ collection: 'events', where: { title: { contains: 'wallet-' } }, depth: 0 })
  for (const e of docs) {
    await payload.delete({ collection: 'tickets', where: { event: { equals: e.id } }, overrideAccess: true })
    await payload.delete({ collection: 'orders', where: { event: { equals: e.id } }, overrideAccess: true })
    await payload.delete({ collection: 'ticket-tiers', where: { event: { equals: e.id } } })
    await payload.delete({ collection: 'events', id: e.id })
  }
  await payload.delete({ collection: 'venues', where: { name: { contains: 'wallet-' } } })
}

const passJson = async (code: string) => {
  const file = await walletPassFor(payload, code, signer)
  return file && JSON.parse(strFromU8(unzipSync(file)['pass.json']))
}

const switchWallet = (on: boolean) => payload.updateGlobal({ slug: 'feature-flags', data: { enabled: on ? ['appleWallet'] : [] } })

describe('Apple Wallet passes for real tickets', () => {
  beforeAll(async () => {
    const env = testWalletEnv()
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value)
    signer = loadSigner({ cert: env.APPLE_PASS_CERT, key: env.APPLE_PASS_KEY, wwdr: env.APPLE_WWDR_CERT })
    payload = await getPayload({ config: await config })
    vi.spyOn(payload, 'sendEmail').mockResolvedValue(undefined as never)
    await cleanup()
    const venue = await payload.create({ collection: 'venues', data: { name: `The GLC ${tag}`, slug: tag, city: 'Whistler, BC' } })
    event = await payload.create({
      collection: 'events',
      data: { title: `Night ${tag}`, slug: tag, date: new Date(Date.now() + 5 * 86_400_000).toISOString(), category: 'club-nights', venue: venue.id, _status: 'published' },
    })
    const tier = await payload.create({ collection: 'ticket-tiers', data: { event: event.id, name: 'Early bird', price: 20, capacity: 10, sortOrder: 1 } })
    await switchWallet(true)
    deps = { payload, square: null, mode: 'fake', siteUrl: 'https://cirque.test', appleWallet: true }
    const res = await startCheckout(deps, { eventId: event.id, quantities: { [tier.id]: 2 }, name: 'Ada Lovelace', email: `${tag}@example.com`, acceptPolicy: true })
    if (!res.ok || res.next !== 'pay') throw new Error('checkout failed')
    const order = (await findOrderByToken(payload, res.token))!
    orderId = order.id
    const held = await payload.find({ collection: 'tickets', where: { order: { equals: orderId } }, overrideAccess: true })
    // Nothing for a ticket that isn't paid for yet.
    expect(await walletPassFor(payload, held.docs[0].code, signer)).toBeNull()
    await payOrder(deps, { token: res.token, sourceId: 'fake-ok' })
    tickets = await orderTickets(payload, orderId)
  })
  afterAll(async () => {
    await switchWallet(false)
    vi.unstubAllEnvs()
    await cleanup()
  })

  it('makes a pass with the ticket, event and venue on it', async () => {
    const pass = await passJson(tickets[0].code)
    expect(pass).toMatchObject({ passTypeIdentifier: TEST_PASS_TYPE_ID, teamIdentifier: TEST_TEAM_ID, serialNumber: tickets[0].code })
    expect(pass.barcodes[0].message).toBe(tickets[0].code)
    expect(pass.eventTicket.primaryFields[0].value).toBe(event.title)
    expect(pass.eventTicket.secondaryFields[0].value).toBe(`The GLC ${tag}`)
    expect(pass.eventTicket.auxiliaryFields.map((f: { value: string }) => f.value)).toEqual(['Early bird', 'Ada Lovelace'])
  })

  it('offers no pass, on the site or by email, while the feature is switched off', async () => {
    await switchWallet(false)
    const res = await GET(new Request('http://x'), { params: Promise.resolve({ code: tickets[0].code }) })
    expect(res.status).toBe(404)
    await sendTicketsEmail(deps, orderId)
    expect(String(vi.mocked(payload.sendEmail).mock.lastCall![0].html)).not.toContain('/tickets/wallet/')
    await switchWallet(true)
  })

  it('serves the pass, and stops one being fetched over and over', async () => {
    const get = (code: string) => GET(new Request('http://x'), { params: Promise.resolve({ code }) })
    const first = await get(tickets[0].code)
    expect(first.status).toBe(200)
    expect(first.headers.get('content-type')).toBe('application/vnd.apple.pkpass')
    for (let i = 0; i < 9; i++) expect((await get(tickets[0].code)).status).toBe(200)
    expect((await get(tickets[0].code)).status).toBe(429)
    // Junk is always just not found: it never reaches the limiter.
    for (let i = 0; i < 12; i++) expect((await get('junk')).status).toBe(404)
    // Other tickets are not held up.
    expect((await get(tickets[1].code)).status).toBe(200)
  })

  it('links each ticket to its pass in the email only when Wallet is set up', async () => {
    const send = vi.mocked(payload.sendEmail)
    await sendTicketsEmail(deps, orderId)
    const html = String(send.mock.lastCall![0].html)
    for (const t of tickets) expect(html).toContain(`https://cirque.test/tickets/wallet/${t.code}`)
    await sendTicketsEmail({ ...deps, appleWallet: false }, orderId)
    expect(String(send.mock.lastCall![0].html)).not.toContain('/tickets/wallet/')
  })

  it('refuses codes that are unknown, malformed, used or refunded', async () => {
    expect(await walletPassFor(payload, 'ZZZZZZZZZZZZZZZZZZZZ', signer)).toBeNull()
    expect(await walletPassFor(payload, "' OR 1=1", signer)).toBeNull()
    await payload.update({ collection: 'tickets', id: tickets[1].id, data: { status: 'checked-in' }, overrideAccess: true })
    expect(await walletPassFor(payload, tickets[1].code, signer)).toBeNull()
    await refundOrder(deps, orderId, 'Cancelled')
    expect(await walletPassFor(payload, tickets[0].code, signer)).toBeNull()
  })
})
