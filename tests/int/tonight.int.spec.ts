// @vitest-environment node
import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { defaultRides } from '@/lib/defaults'
import type { FeatureKey } from '@/lib/featureFlags'
import type { RunItem } from '@/lib/plan/runSheet'
import { savePlan } from '@/lib/plan/store'
import { loadTonight, tonightPath } from '@/lib/plan/tonightStore'

let payload: Payload
let adminToken = ''
const tag = `tonight-${Date.now()}`
const HOUR = 36e5

const switchOn = (...enabled: FeatureKey[]) => payload.updateGlobal({ slug: 'feature-flags', data: { enabled } })
const api = async (path: string, token?: string) => {
  const res = await handleEndpoints({
    config,
    request: new Request(`http://localhost:3000/api${path}`, { headers: token ? { Authorization: `JWT ${token}` } : {} }),
  })
  return { status: res.status, text: await res.text() }
}
const items: RunItem[] = [
  { id: 'a', kind: 'set', title: 'Suski', start: 0, length: 120, note: 'NOTE-SECRET', who: 'WHO-SECRET' },
  { id: 'b', kind: 'set', title: 'GUEST-SECRET', start: 120, length: 60, teamOnly: true },
  { id: 'c', kind: 'job', title: 'JOB-SECRET', start: 60, length: 0 },
]
/** An event starting this many hours from now, four hours long, with a run sheet. */
const makeEvent = async (inHours: number, over: object = {}) => {
  const start = Date.now() + inHours * HOUR
  const event = await payload.create({
    collection: 'events',
    data: { title: `Night ${tag}`, slug: `${tag}-${Math.random().toString(36).slice(2)}`, date: new Date(start).toISOString(), endDate: new Date(start + 4 * HOUR).toISOString(), category: 'club-nights', _status: 'published', ...over },
  })
  await savePlan(payload, 'run-sheets', event.id, items, 0)
  return event
}

describe('the Tonight page', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const login = { email: `${tag}@example.com`, password: 'a-long-pass-1' }
    await payload.create({ collection: 'users', data: { ...login, role: 'admin' } })
    adminToken = (await payload.login({ collection: 'users', data: login })).token!
    await switchOn('tonight', 'runSheet')
  })
  afterAll(async () => {
    await switchOn()
    await payload.delete({ collection: 'events', where: { title: { contains: tag } } })
    await payload.delete({ collection: 'users', where: { email: { contains: tag } } })
  })

  it('gives anyone the set times and rides, and nothing that is for the team', async () => {
    const event = await makeEvent(-1)
    const { status, text } = await api(`/tonight/${event.id}`)
    expect(status).toBe(200)
    expect(text).not.toContain('SECRET')
    const { tonight } = JSON.parse(text)
    expect(tonight).toMatchObject({ eventId: event.id, end: 240, sets: [{ title: 'Suski', start: 0, length: 120 }] })
    expect(tonight.rides.map((r: { name: string }) => r.name)).toEqual(defaultRides.map((r) => r.name))
  })

  it('keeps set times back until the night, and for drafts and unknown events', async () => {
    const later = await makeEvent(3.1)
    const past = await makeEvent(-12)
    const draft = await makeEvent(-1, { _status: 'draft' })
    for (const id of [later.id, past.id, draft.id, 999999999, 'abc']) {
      expect(await api(`/tonight/${id}`), String(id)).toEqual({ status: 200, text: '{"tonight":null}' })
    }
    const at = (hours: number) => loadTonight(payload, later, new Date(Date.parse(later.date) + hours * HOUR))
    expect(await at(-3.01)).toBeNull()
    expect(await at(-2.99)).not.toBeNull()
    expect(await at(6.99)).not.toBeNull()
    expect(await at(7.01)).toBeNull()
  })

  it('is off with its switch, and drops the set times with the run sheet’s', async () => {
    const event = await makeEvent(-1)
    try {
      await switchOn('runSheet')
      expect(await loadTonight(payload, event)).toBeNull()
      expect(await tonightPath(payload)).toBeUndefined()
      expect((await api('/globals/getting-home', adminToken)).status).toBe(403)
      await switchOn('tonight')
      expect(await loadTonight(payload, event)).toMatchObject({ sets: [], rides: [{}, {}, {}] })
    } finally {
      await switchOn('tonight', 'runSheet')
    }
  })

  it('shows the rides as edited, and hides itself when there is nothing to say', async () => {
    const event = await makeEvent(-1)
    try {
      await payload.updateGlobal({ slug: 'getting-home', data: { rides: [{ name: 'Test Cab', phone: '604-555-0123' }] } })
      expect((await loadTonight(payload, event))!.rides).toEqual([{ name: 'Test Cab', details: null, phone: '604-555-0123', link: null }])
      await expect(payload.updateGlobal({ slug: 'getting-home', data: { rides: [{ name: 'Bad', phone: 'ring me' }] } })).rejects.toThrow()
      await payload.updateGlobal({ slug: 'getting-home', data: { rides: [] } })
      expect((await loadTonight(payload, event))!.rides).toEqual([])
      await savePlan(payload, 'run-sheets', event.id, [], 1)
      expect(await loadTonight(payload, event)).toBeNull()
    } finally {
      await payload.updateGlobal({ slug: 'getting-home', data: { rides: defaultRides } })
    }
  })

  it('lets admins edit the rides, and nobody else read them there', async () => {
    expect((await api('/globals/getting-home', adminToken)).status).toBe(200)
    expect((await api('/globals/getting-home')).status).toBe(403)
  })

  it('sends /tonight to the event that is on, never a draft or one days away', async () => {
    await payload.delete({ collection: 'events', where: { title: { contains: tag } } })
    // Nothing of ours is on. (Asked far ahead, so other test data can't get in the way.)
    const base = Date.now() + 900 * 24 * HOUR
    const at = (h: number) => ({ date: new Date(base + h * HOUR).toISOString(), endDate: new Date(base + (h + 4) * HOUR).toISOString() })
    expect(await tonightPath(payload, new Date(base))).toBeNull()
    await makeEvent(0, { ...at(-2), _status: 'draft' })
    await makeEvent(0, at(48))
    expect(await tonightPath(payload, new Date(base))).toBeNull()
    const on = await makeEvent(0, at(-1))
    await makeEvent(0, at(2))
    expect(await tonightPath(payload, new Date(base))).toBe(`/events/${on.slug}`)
  })
})
