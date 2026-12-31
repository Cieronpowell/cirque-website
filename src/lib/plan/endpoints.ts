import type { Endpoint, PayloadRequest } from 'payload'

import { isFeatureOn, type FeatureKey } from '@/lib/featureFlags'
import { isAdminUser } from '@/lib/ticketing/access'
import { readPlan } from './money'
import { readSheet, type RunItem } from './runSheet'
import { loadPlan, savePlan, setCrewLink, type SaveResult } from './store'

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })

/** The event's id when this person may use the feature, else the response to send. */
async function allow(req: PayloadRequest, feature: FeatureKey): Promise<number | Response> {
  if (!req.user) return json({ error: 'Please log in again.' }, 401)
  if (!isAdminUser(req.user)) return json({ error: 'Admins only.' }, 403)
  if (!(await isFeatureOn(req.payload, feature))) return json({ error: 'This feature is switched off.' }, 404)
  const id = Number(req.routeParams?.eventId)
  return Number.isInteger(id) && id > 0 ? id : json({ error: 'That event was not found.' }, 404)
}

async function body(req: PayloadRequest): Promise<Record<string, unknown>> {
  try {
    const data: unknown = await req.json?.()
    return data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

const answer = (res: SaveResult<unknown>) => {
  if (res.ok) return json(res)
  if (res.status === 409) return json({ error: 'Someone else changed this a moment ago.', value: res.value, rev: res.rev }, 409)
  return json({ error: 'That event was not found.' }, 404)
}

const revOf = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 ? (v as number) : 0)

export const planEndpoints: Endpoint[] = [
  {
    // So a second phone picks up changes made on the first.
    path: '/run-sheet/:eventId',
    method: 'get',
    handler: async (req) => {
      const id = await allow(req, 'runSheet')
      if (typeof id !== 'number') return id
      return json((await loadPlan<RunItem[]>(req.payload, 'run-sheets', id)) ?? { value: [], rev: 0 })
    },
  },
  {
    path: '/run-sheet/:eventId',
    method: 'post',
    handler: async (req) => {
      const id = await allow(req, 'runSheet')
      if (typeof id !== 'number') return id
      const data = await body(req)
      const sheet = readSheet(data.value)
      if ('error' in sheet) return json(sheet, 400)
      return answer(await savePlan(req.payload, 'run-sheets', id, sheet.items, revOf(data.rev)))
    },
  },
  {
    path: '/run-sheet/:eventId/link',
    method: 'post',
    handler: async (req) => {
      const id = await allow(req, 'runSheet')
      if (typeof id !== 'number') return id
      const link = await setCrewLink(req.payload, id, (await body(req)).on === true)
      return link ? json(link) : json({ error: 'Add something to the run sheet first.' }, 404)
    },
  },
  {
    path: '/money-plan/:eventId',
    method: 'post',
    handler: async (req) => {
      const id = await allow(req, 'moneyForecast')
      if (typeof id !== 'number') return id
      const data = await body(req)
      const plan = readPlan(data.value)
      if ('error' in plan) return json(plan, 400)
      return answer(await savePlan(req.payload, 'money-plans', id, plan.plan, revOf(data.rev)))
    },
  },
]
