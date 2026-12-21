import type { Endpoint, Payload, PayloadRequest } from 'payload'

import { isAdminUser } from '@/lib/ticketing/access'
import { eventData, linkField, validateNewEvent, type Errors, type NewEventInput } from './newEvent'

export const NEW_EVENT_PATH = '/admin/new-event'

export type CreateResult = { ok: true; id: number; newDjIds: number[] } | { ok: false; errors: Errors }

/**
 * Makes the event, any new DJs (reusing a profile that already has the same name) and its ticket
 * tiers. If a step fails, what was made so far is removed so nothing half-finished is left behind.
 */
export async function createNewEvent(payload: Payload, input: NewEventInput, req?: PayloadRequest): Promise<CreateResult> {
  const errors = validateNewEvent(input)
  if (Object.keys(errors).length) return { ok: false, errors }

  const made: { djs: number[]; event?: number } = { djs: [] }
  try {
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
      data: eventData(input, djIds),
      draft: !input.publish,
      req,
    })
    made.event = event.id

    if (input.tickets.mode === 'tiers') {
      for (const [i, tier] of input.tickets.tiers.entries()) {
        await payload.create({
          collection: 'ticket-tiers',
          data: { event: event.id, name: tier.name.trim(), price: tier.price, capacity: tier.capacity, sortOrder: i + 1 },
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
    throw err
  }
}

export const newEventEndpoints: Endpoint[] = [
  {
    path: NEW_EVENT_PATH,
    method: 'post',
    handler: async (req) => {
      if (!req.user) return Response.json({ error: 'Please log in.' }, { status: 401 })
      if (!isAdminUser(req.user)) return Response.json({ error: 'Admins only.' }, { status: 403 })
      let input: NewEventInput
      try {
        input = (await req.json?.()) as NewEventInput
      } catch {
        return Response.json({ errors: { form: 'Something went wrong sending the form. Try again.' } }, { status: 400 })
      }
      try {
        const res = await createNewEvent(req.payload, input, req)
        return res.ok ? Response.json(res, { status: 201 }) : Response.json(res, { status: 400 })
      } catch (err) {
        req.payload.logger.error({ err }, 'Add an event failed')
        return Response.json({ errors: { form: 'The event could not be saved. Nothing was created; try again.' } }, { status: 500 })
      }
    },
  },
]
