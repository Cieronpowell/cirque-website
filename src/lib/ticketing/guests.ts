import type { Payload } from 'payload'

import type { Guest, User } from '@/payload-types'
import { setColumnsIf } from './cas'
import { parseGuestLines, partySize, type DoorGuest } from './guestList'

const idOf = (v: number | { id: number }) => (typeof v === 'object' ? v.id : v)
const timeOf = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-CA', { timeZone: 'America/Vancouver', hour: 'numeric', minute: '2-digit' })

export type AddGuestsResult =
  | { ok: true; added: number; skipped: string[] }
  | { ok: false; status: 400 | 404 | 500; error: string }

/**
 * Adds a pasted list to an event. Nothing is saved if any line can't be read. If saving itself
 * fails partway, it says how far it got; adding the same list again skips the names already in.
 */
export async function addGuests(payload: Payload, eventId: number | string, text: string): Promise<AddGuestsResult> {
  const id = Number(eventId)
  const event = Number.isInteger(id)
    ? await payload.find({ collection: 'events', where: { id: { equals: id } }, limit: 1, depth: 0, joins: false, draft: true, overrideAccess: true })
    : null
  if (!event?.docs.length) return { ok: false, status: 404, error: 'Event not found.' }
  const current = await payload.find({
    collection: 'guests',
    where: { event: { equals: id } },
    pagination: false,
    depth: 0,
    select: { name: true },
    overrideAccess: true,
  })
  const { guests, skipped, errors } = parseGuestLines(text, current.docs.map((g) => g.name))
  if (errors.length) return { ok: false, status: 400, error: errors.join(' ') }
  if (!guests.length && !skipped.length) return { ok: false, status: 400, error: 'Type at least one name.' }
  let added = 0
  try {
    for (const g of guests) {
      await payload.create({ collection: 'guests', data: { ...g, event: id, arrived: 0 }, depth: 0, overrideAccess: true })
      added++
    }
  } catch (err) {
    payload.logger.error({ err, event: id, added }, 'Could not add every guest')
    return {
      ok: false,
      status: 500,
      error: `Only ${added} of ${guests.length} guests were added. Add the same list again to finish; names already on it are skipped.`,
    }
  }
  return { ok: true, added: guests.length, skipped }
}

const MAX_RESULTS = 20

/** Finds one event's guests by name or note ("with DJ Nova"), for the door page's search. */
export async function searchDoorGuests(
  payload: Payload,
  input: { eventId: string; query: string },
): Promise<{ guests: DoorGuest[]; more: boolean }> {
  const { docs, hasNextPage } = await payload.find({
    collection: 'guests',
    where: {
      and: [
        { event: { equals: input.eventId } },
        { or: [{ name: { contains: input.query } }, { note: { contains: input.query } }] },
      ],
    },
    sort: ['name', 'id'],
    limit: MAX_RESULTS,
    depth: 0,
    overrideAccess: true,
  })
  return {
    more: hasNextPage,
    guests: docs.map((g) => ({ id: String(g.id), name: g.name, note: g.note ?? '', size: partySize(g), arrived: g.arrived ?? 0 })),
  }
}

/** `title` replaces the result screen's usual heading, which talks about scanning. */
export type GuestCheckIn = {
  result: 'ok' | 'already' | 'invalid' | 'unknown'
  title?: string
  message: string
  arrived?: number
}

/**
 * Lets `count` people from one guest list entry in. A group can arrive in parts, so the entry
 * keeps a running total that never goes past the guest plus who they can bring.
 */
export async function checkInGuest(
  payload: Payload,
  input: { guestId: number | string; eventId: number | string; count: number; user: Pick<User, 'id'>; now?: Date },
): Promise<GuestCheckIn> {
  const id = Number(input.guestId)
  if (!Number.isInteger(id) || !Number.isInteger(input.count) || input.count < 1) return { result: 'invalid', message: 'Not on the guest list.' }

  // Another phone can change the entry between our read and write: read again and retry.
  for (let attempt = 0; attempt < 3; attempt++) {
    const { docs } = await payload.find({ collection: 'guests', where: { id: { equals: id } }, limit: 1, depth: 0, overrideAccess: true })
    const guest: Guest | undefined = docs[0]
    if (!guest || String(idOf(guest.event)) !== String(input.eventId))
      return { result: 'invalid', message: 'Not on the guest list for this event.' }

    const size = partySize(guest)
    const arrived = guest.arrived ?? 0
    const left = size - arrived
    if (left <= 0) {
      const at = guest.checkedInAt ? ` at ${timeOf(guest.checkedInAt)}` : ''
      return { result: 'already', title: 'Already in', arrived, message: `${size > 1 ? `All ${size} already in` : 'Already in'}${at}. ${guest.name}` }
    }
    if (input.count > left) return { result: 'already', title: 'Too many people', arrived, message: `Only ${left} left on this entry. ${guest.name}` }

    const next = arrived + input.count
    const won = await setColumnsIf(
      payload,
      'guests',
      id,
      // plusOnes too, so an edit in the admin at the same moment can't let extra people in.
      { arrived: guest.arrived, plusOnes: guest.plusOnes },
      { arrived: next, checkedInAt: (input.now ?? new Date()).toISOString(), checkedInBy: Number(input.user.id) },
    )
    if (won) {
      const note = guest.note ? ` · ${guest.note}` : ''
      return { result: 'ok', arrived: next, message: `Welcome! ${guest.name} · Guest list${size > 1 ? ` · ${next} of ${size} in` : ''}${note}` }
    }
  }
  return { result: 'unknown', message: 'Someone else is checking this guest in. Try again.' }
}
