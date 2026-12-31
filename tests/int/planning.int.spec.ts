// @vitest-environment node
import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { loadEventOverview } from '@/lib/admin/eventOverview'
import type { FeatureKey } from '@/lib/featureFlags'
import { startingPlan } from '@/lib/plan/money'
import type { RunItem } from '@/lib/plan/runSheet'
import { loadCrewSheet, loadForecast, loadRunSheet, savePlan } from '@/lib/plan/store'

let payload: Payload
let adminToken = ''
let doorToken = ''
const tag = `plan-${Date.now()}`

/** A real REST request, through the same handler the site uses. */
const api = async (path: string, token?: string, body?: unknown) => {
  const res = await handleEndpoints({
    config,
    request: new Request(`http://localhost:3000/api${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'content-type': 'application/json', ...(token ? { Authorization: `JWT ${token}` } : {}) },
    }),
  })
  return { status: res.status, data: (await res.json()) as Record<string, unknown> }
}
const switchOn = (...enabled: FeatureKey[]) => payload.updateGlobal({ slug: 'feature-flags', data: { enabled } })
const start = Date.now() + 7 * 864e5
const makeEvent = async (over: object = {}) => {
  const event = await payload.create({
    collection: 'events',
    data: { title: `Night ${tag}`, date: new Date(start).toISOString(), endDate: new Date(start + 4 * 36e5).toISOString(), category: 'club-nights', lineup: [{ name: 'Suski' }], _status: 'draft', ...over },
    draft: true,
  })
  return event.id
}
const items: RunItem[] = [
  { id: 'a', kind: 'set', title: 'Suski', start: 0, length: 240 },
  { id: 'b', kind: 'job', title: 'Pay the DJs', start: 250, length: 0, teamOnly: true },
]

describe('planning an event', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    for (const role of ['admin', 'door'] as const) {
      const login = { email: `${role}-${tag}@example.com`, password: 'a-long-pass-1' }
      await payload.create({ collection: 'users', data: { ...login, role } })
      const { token } = await payload.login({ collection: 'users', data: login })
      if (role === 'admin') adminToken = token!
      else doorToken = token!
    }
    await switchOn('runSheet', 'moneyForecast')
  })
  afterAll(async () => {
    await switchOn()
    await payload.delete({ collection: 'ledger-entries', where: { description: { contains: tag } } })
    await payload.delete({ collection: 'ticket-tiers', where: { name: { contains: tag } } })
    await payload.delete({ collection: 'events', where: { title: { contains: tag } } })
    await payload.delete({ collection: 'users', where: { email: { contains: tag } } })
  })

  it('saves a run sheet and reads it back', async () => {
    const id = await makeEvent()
    expect(await loadRunSheet(payload, id)).toMatchObject({ names: ['Suski'], items: [], rev: 0, night: { end: 240 } })
    expect(await api(`/run-sheet/${id}`, adminToken)).toMatchObject({ status: 200, data: { value: [], rev: 0 } })
    expect(await api(`/run-sheet/${id}`, adminToken, { value: items, rev: 0 })).toMatchObject({ status: 200, data: { ok: true, rev: 1 } })
    expect(await api(`/run-sheet/${id}`, adminToken)).toMatchObject({ data: { value: items, rev: 1 } })
    expect((await loadEventOverview(payload, id))!.runSheet).toEqual({ sets: 1, problems: 0 })
  })

  it('refuses a bad sheet and an event that is not there', async () => {
    const id = await makeEvent()
    expect(await api(`/run-sheet/${id}`, adminToken, { value: [{ ...items[0], title: '' }], rev: 0 })).toMatchObject({ status: 400, data: { error: 'Every line needs a name.' } })
    expect((await loadRunSheet(payload, id))!.rev).toBe(0)
    for (const bad of ['999999999', 'abc', '0']) expect((await api(`/run-sheet/${bad}`, adminToken, { value: items, rev: 0 })).status).toBe(404)
  })

  it('never lets one person undo another: the late save gets the newer version instead', async () => {
    const id = await makeEvent()
    await savePlan(payload, 'run-sheets', id, items, 0)
    const save = (title: string) => savePlan(payload, 'run-sheets', id, [{ ...items[0], title }], 1)
    const results = await Promise.all([save('One'), save('Two'), save('Three')])
    expect(results.filter((r) => r.ok)).toEqual([{ ok: true, rev: 2 }])
    const kept = (await loadRunSheet(payload, id))!.items[0].title
    const clash = results.find((r) => !r.ok)
    expect(clash).toMatchObject({ status: 409, rev: 2, value: [{ title: kept }] })
  })

  it('makes one plan when two people save first together', async () => {
    const id = await makeEvent()
    const save = () => savePlan(payload, 'run-sheets', id, items, 0)
    const results = await Promise.all([save(), save()])
    expect(results.filter((r) => r.ok)).toHaveLength(1)
    expect((await payload.count({ collection: 'run-sheets', where: { event: { equals: id } } })).totalDocs).toBe(1)
  })

  it('shares a sheet by link without team-only lines, until the link is replaced or turned off', async () => {
    const id = await makeEvent()
    const link = (on: boolean) => api(`/run-sheet/${id}/link`, adminToken, { on })
    expect((await link(true)).status).toBe(404) // nothing to share yet
    await savePlan(payload, 'run-sheets', id, items, 0)
    const first = (await link(true)).data.key as string
    expect(first).toMatch(/^[0-9a-f]{32}$/)
    expect((await loadCrewSheet(payload, first))!.items).toEqual([items[0]])
    // Making the link must not look like someone else's edit.
    expect(await savePlan(payload, 'run-sheets', id, items, 1)).toEqual({ ok: true, rev: 2 })
    const second = (await link(true)).data.key as string
    expect(await loadCrewSheet(payload, first)).toBeNull()
    expect(await loadCrewSheet(payload, second)).not.toBeNull()
    await switchOn('moneyForecast')
    expect(await loadCrewSheet(payload, second)).toBeNull()
    await switchOn('runSheet', 'moneyForecast')
    expect((await link(false)).data).toEqual({ key: null })
    expect(await loadCrewSheet(payload, second)).toBeNull()
    for (const bad of ['', 'null', "' or 1=1"]) expect(await loadCrewSheet(payload, bad)).toBeNull()
  })

  it('works out a forecast from the room, the tiers and logged costs', async () => {
    const id = await makeEvent()
    await payload.create({ collection: 'ticket-tiers', data: { event: id, name: `GA ${tag}`, price: 20, capacity: 120 } })
    await payload.create({ collection: 'ticket-tiers', data: { event: id, name: `Hidden ${tag}`, price: 99, capacity: 10, active: false } })
    await payload.create({ collection: 'ledger-entries', data: { event: id, type: 'expense', category: 'venue', description: `Room ${tag}`, amount: 450.5, date: new Date().toISOString() } })
    await payload.create({ collection: 'ledger-entries', data: { event: id, type: 'income', category: 'sponsorship', description: `Sponsor ${tag}`, amount: 100, date: new Date().toISOString() } })
    const data = (await loadForecast(payload, id))!
    expect(data).toMatchObject({
      ended: false,
      tiers: [{ price: 20, capacity: 120 }],
      actuals: { sold: 0, income: 0, logged: { venue: 45_050 } },
      result: { otherIncome: 10_000, costs: 45_050, profit: -35_050 },
      plan: { capacity: 120, doorPrice: 20 },
      rev: 0,
    })
    expect((await loadEventOverview(payload, id))!.forecast).toMatchObject({ costed: true, need: expect.any(Number) })
    const plan = { ...data.plan, people: 90 }
    expect(await api(`/money-plan/${id}`, adminToken, { value: plan, rev: 0 })).toMatchObject({ status: 200, data: { rev: 1 } })
    expect((await loadForecast(payload, id))!.plan).toEqual(plan)
    expect((await api(`/money-plan/${id}`, adminToken, { value: { ...plan, people: 500 }, rev: 1 })).status).toBe(400)
  })

  it('keeps plans from visitors and door staff, through every way in', async () => {
    const id = await makeEvent()
    await savePlan(payload, 'run-sheets', id, items, 0)
    await savePlan(payload, 'money-plans', id, startingPlan({ tiers: [] }), 0)
    for (const token of [undefined, doorToken]) {
      const refused = token ? 403 : 401
      expect((await api(`/run-sheet/${id}`, token)).status).toBe(refused)
      expect((await api(`/run-sheet/${id}`, token, { value: [], rev: 1 })).status).toBe(refused)
      expect((await api(`/run-sheet/${id}/link`, token, { on: true })).status).toBe(refused)
      expect((await api(`/money-plan/${id}`, token, { value: {}, rev: 1 })).status).toBe(refused)
      for (const c of ['run-sheets', 'money-plans']) expect((await api(`/${c}`, token)).status).toBe(403)
    }
    // Even an admin can't skip the checks by writing to the collection.
    expect((await api('/run-sheets', adminToken, { event: id, items: 'x' })).status).toBe(403)
  })

  it('is out of reach while each feature is off', async () => {
    const id = await makeEvent()
    await savePlan(payload, 'run-sheets', id, items, 0)
    await switchOn()
    try {
      for (const path of [`/run-sheet/${id}`, `/run-sheet/${id}/link`, `/money-plan/${id}`]) expect((await api(path, adminToken, { value: items, rev: 1, on: true })).status).toBe(404)
      for (const c of ['run-sheets', 'money-plans']) expect((await api(`/${c}`, adminToken)).status).toBe(403)
      const o = (await loadEventOverview(payload, id))!
      expect([o.runSheet, o.forecast]).toEqual([undefined, undefined])
    } finally {
      await switchOn('runSheet', 'moneyForecast')
    }
  })

  it('counts a night as over at its end time, or some hours after the start when none is set', async () => {
    const at = async (id: number, hours: number) => (await loadForecast(payload, id, new Date(start + hours * 36e5)))!.ended
    const timed = await makeEvent()
    expect([await at(timed, 3), await at(timed, 4)]).toEqual([false, true])
    const open = await makeEvent({ endDate: null })
    expect([await at(open, 1), await at(open, 7)]).toEqual([false, true])
  })

  it('goes when its event is deleted', async () => {
    const id = await makeEvent()
    await savePlan(payload, 'run-sheets', id, items, 0)
    await savePlan(payload, 'money-plans', id, startingPlan({ tiers: [] }), 0)
    await payload.delete({ collection: 'events', id })
    for (const collection of ['run-sheets', 'money-plans'] as const) {
      expect((await payload.count({ collection, where: { event: { equals: id } } })).totalDocs).toBe(0)
    }
  })
})
