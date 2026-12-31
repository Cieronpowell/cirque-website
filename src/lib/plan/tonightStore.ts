import type { Endpoint, Payload } from 'payload'

import type { Event } from '@/payload-types'
import { isFeatureOn } from '@/lib/featureFlags'
import { hasEnded, upcomingWhere } from '@/lib/eventQueries'
import { startClock, type RunItem } from './runSheet'
import { endOffset, loadPlan } from './store'
import { guestSets, isShowing, pickTonight, SHOWS_BEFORE, type Tonight } from './tonight'

type Night = Pick<Event, 'id' | 'date' | 'endDate'>

/**
 * What guests may see of a published event right now, or null when it isn't on tonight or the feature
 * is off. Set times stay on the server until then, so nobody can look them up early.
 */
export async function loadTonight(payload: Payload, event: Night, now = new Date()): Promise<Tonight | null> {
  const at = (now.getTime() - Date.parse(event.date)) / 60_000
  if (at < -SHOWS_BEFORE || hasEnded(event, now) || !(await isFeatureOn(payload, 'tonight'))) return null
  const [sheet, home] = await Promise.all([
    // The run sheet's own switch counts too: with it off, nobody could correct a wrong time.
    isFeatureOn(payload, 'runSheet').then((on) => (on ? loadPlan<RunItem[]>(payload, 'run-sheets', event.id) : null)),
    payload.findGlobal({ slug: 'getting-home', depth: 0 }),
  ])
  const sets = guestSets(sheet?.value ?? [])
  const rides = (home.rides ?? []).map(({ name, details, phone, link }) => ({ name, details, phone, link }))
  const end = endOffset(event)
  if ((!sets.length && !rides.length) || !isShowing({ end, sets }, at)) return null
  return { eventId: event.id, date: event.date, clock: startClock(event.date), end, sets, rides }
}

/** The address of the event that is on, for /tonight. Null when nothing is; undefined when the feature is off. */
export async function tonightPath(payload: Payload, now = new Date()): Promise<string | null | undefined> {
  if (!(await isFeatureOn(payload, 'tonight'))) return undefined
  const soon = new Date(now.getTime() + SHOWS_BEFORE * 60_000).toISOString()
  const { docs } = await payload.find({
    collection: 'events',
    where: { and: [{ _status: { equals: 'published' } }, upcomingWhere(now), { date: { less_than_equal: soon } }] },
    sort: '-date',
    limit: 10,
    depth: 0,
    joins: false,
    overrideAccess: false,
  })
  const event = pickTonight(docs, now)
  return event ? `/events/${event.slug}` : null
}

export const tonightEndpoints: Endpoint[] = [
  {
    // Open to everyone: an event page left open asks this for the latest times.
    path: '/tonight/:eventId',
    method: 'get',
    handler: async ({ payload, routeParams }) => {
      const id = Number(routeParams?.eventId)
      const { docs } = Number.isInteger(id)
        ? await payload.find({
            collection: 'events',
            where: { and: [{ id: { equals: id } }, { _status: { equals: 'published' } }] },
            limit: 1,
            depth: 0,
            joins: false,
            overrideAccess: false,
          })
        : { docs: [] }
      return Response.json({ tonight: docs[0] ? await loadTonight(payload, docs[0]) : null }, { headers: { 'cache-control': 'no-store' } })
    },
  },
]
