import type { Endpoint, Payload, PayloadRequest } from 'payload'

import { isAdminUser } from '@/lib/ticketing/access'
import { eventData, isNewEventShape, linkField, validateNewEvent, type Errors, type NewEventInput } from './newEvent'

export const NEW_EVENT_PATH = '/admin/new-event'

export type CreateResult = { ok: true; id: number; newDjIds: number[] } | { ok: false; errors: Errors }

/**
 * Makes the event, a new venue and any new DJs (reusing a record that already has the same name)
 * and its ticket tiers. If a step fails, what was made so far is removed so nothing half-finished is left behind.
 */
export async function createNewEvent(payload: Payload, input: NewEventInput, req?: PayloadRequest): Promise<CreateResult> {
  const errors = validateNewEvent(input)
  if (Object.keys(errors).length) return { ok: false, errors }
  const missing = await missingRecords(payload, input, req)
  if (Object.keys(missing).length) return { ok: false, errors: missing }

  const made: { djs: number[]; venue?: number; event?: number } = { djs: [] }
  try {
    let venueId: number | null = null
    const v = input.venue
    if (v && 'newVenue' in v) {
      const name = v.newVenue.name.trim()
      const existing = await payload.find({ collection: 'venues', where: { name: { equals: name } }, limit: 1, depth: 0, joins: false, req })
      if (existing.docs[0]) venueId = existing.docs[0].id
      else {
        const venue = await payload.create({
          collection: 'venues',
          data: { name, address: v.newVenue.address?.trim() || null, capacity: v.newVenue.capacity ?? null },
          req,
        })
        made.venue = venueId = venue.id
      }
    } else if (v) venueId = v.id

    const djIds: number[] = []
    for (const entry of input.lineup ?? []) {
      if (!('newDj' in entry)) {
        djIds.push(entry.id)
        continue
      }
      const name = entry.newDj.name.trim()
      const existing = await payload.find({
        collection: 'djs',
        where: { name: { equals: name } },
        limit: 1,
        depth: 0,
        joins: false,
        req,
      })
      if (existing.docs[0]) {
        djIds.push(existing.docs[0].id)
        continue
      }
      const dj = await payload.create({ collection: 'djs', data: { name, links: linkField(entry.newDj.link) }, req })
      made.djs.push(dj.id)
      djIds.push(dj.id)
    }

    const event = await payload.create({
      collection: 'events',
      data: eventData(input, djIds, venueId),
      draft: !input.publish,
      req,
    })
    made.event = event.id

    if (input.tickets.mode === 'tiers') {
      for (const [i, tier] of input.tickets.tiers.entries()) {
        await payload.create({
          collection: 'ticket-tiers',
          data: {
            event: event.id,
            name: tier.name.trim(),
            price: tier.price,
            capacity: tier.capacity,
            maxPerBuyer: tier.maxPerBuyer ?? null,
            sortOrder: i + 1,
          },
          req,
        })
      }
    }
    return { ok: true, id: event.id, newDjIds: made.djs }
  } catch (err) {
    if (made.event) {
      await payload.delete({ collection: 'ticket-tiers', where: { event: { equals: made.event } }, req }).catch(() => {})
      await payload.delete({ collection: 'events', id: made.event, req }).catch(() => {})
    }
    for (const id of made.djs) await payload.delete({ collection: 'djs', id, req }).catch(() => {})
    if (made.venue) await payload.delete({ collection: 'venues', id: made.venue, req }).catch(() => {})
    throw err
  }
}

/** Plain errors for a chosen venue or DJ that no longer exists (deleted in another tab, say). */
async function missingRecords(payload: Payload, input: NewEventInput, req?: PayloadRequest): Promise<Errors> {
  const errors: Errors = {}
  const v = input.venue
  if (v && 'id' in v) {
    const found = await payload.count({ collection: 'venues', where: { id: { equals: v.id } }, req })
    if (!found.totalDocs) errors.venue = 'That venue has been removed. Pick another or add it again.'
  }
  const lineup = input.lineup ?? []
  const ids = lineup.flatMap((e) => ('id' in e ? [e.id] : []))
  if (ids.length) {
    const found = await payload.find({
      collection: 'djs',
      where: { id: { in: ids } },
      pagination: false,
      depth: 0,
      joins: false,
      select: {},
      req,
    })
    const there = new Set(found.docs.map((d) => d.id))
    lineup.forEach((e, i) => {
      if ('id' in e && !there.has(e.id)) errors[`lineup.${i}`] = 'This DJ has been removed. Take them off or add them again.'
    })
  }
  return errors
}

export const newEventEndpoints: Endpoint[] = [
  {
    path: NEW_EVENT_PATH,
    method: 'post',
    handler: async (req) => {
      if (!req.user) return Response.json({ error: 'Please log in.' }, { status: 401 })
      if (!isAdminUser(req.user)) return Response.json({ error: 'Admins only.' }, { status: 403 })
      let input: unknown
      try {
        input = await req.json?.()
      } catch {
        return Response.json({ errors: { form: 'Something went wrong sending the form. Try again.' } }, { status: 400 })
      }
      if (!isNewEventShape(input)) {
        return Response.json({ errors: { form: 'Something went wrong sending the form. Try again.' } }, { status: 400 })
      }
      try {
        const res = await createNewEvent(req.payload, input as NewEventInput, req)
        return res.ok ? Response.json(res, { status: 201 }) : Response.json(res, { status: 400 })
      } catch (err) {
        req.payload.logger.error({ err }, 'Add an event failed')
        return Response.json({ errors: { form: 'The event could not be saved. Nothing was created; try again.' } }, { status: 500 })
      }
    },
  },
]
