import type { Payload } from 'payload'

import type { Event, Shot, Ticket } from '@/payload-types'
import { isFeatureOn } from '../featureFlags'
import { isTicketCode } from '../ticketing/codes'
import { cameraPhase, developsAt, looksLikeJpeg, MAX_SHOT_BYTES, SHOTS_PER_ROLL } from './rules'

/**
 * The night camera: every ticket comes with a roll of film that works during the event, and develops
 * at noon the next day. Behind the `nightCamera` feature; see docs/night-camera.md.
 */

const mine = (ticket: number) => ({ ticket: { equals: ticket } })

/** The ticket a camera belongs to, or null when it has no camera: switched off, refunded, or not a ticket. */
export async function findCamera(payload: Payload, code: unknown): Promise<(Ticket & { event: Event }) | null> {
  if (!isTicketCode(code) || !(await isFeatureOn(payload, 'nightCamera'))) return null
  const { docs } = await payload.find({
    collection: 'tickets',
    where: { and: [{ code: { equals: code } }, { status: { in: ['valid', 'checked-in'] } }] },
    limit: 1,
    depth: 1,
    overrideAccess: true,
  })
  return docs[0] && typeof docs[0].event === 'object' ? (docs[0] as Ticket & { event: Event }) : null
}

export const countShots = async (payload: Payload, ticket: number) =>
  (await payload.count({ collection: 'shots', where: mine(ticket), overrideAccess: true })).totalDocs

/** A ticket's own photos, once they have developed. */
export async function developedShots(payload: Payload, ticket: number, now = new Date()): Promise<Shot[]> {
  const { docs } = await payload.find({
    collection: 'shots',
    where: { and: [mine(ticket), { developsAt: { less_than_equal: now.toISOString() } }] },
    sort: 'id',
    limit: SHOTS_PER_ROLL,
    depth: 0,
    overrideAccess: true,
  })
  return docs
}

export type SaveResult = { ok: true; taken: number } | { ok: false; status: number; error: string }

/**
 * Saves one photo. `key` is made by the page for each photo, so sending the same one again after a
 * lost connection doesn't use up another shot.
 */
export async function saveShot(payload: Payload, code: unknown, key: unknown, data: Uint8Array, now = new Date()): Promise<SaveResult> {
  const ticket = await findCamera(payload, code)
  if (!ticket) return { ok: false, status: 404, error: 'This camera was not found.' }
  if (typeof key !== 'string' || !/^[0-9a-f-]{36}$/.test(key)) return { ok: false, status: 400, error: 'Something went wrong with that photo.' }
  const sendKey = `${ticket.id}-${key}`
  const already = () => payload.count({ collection: 'shots', where: { sendKey: { equals: sendKey } }, overrideAccess: true })
  if ((await already()).totalDocs) return { ok: true, taken: await countShots(payload, ticket.id) }

  if (cameraPhase(ticket.event, now) !== 'open') return { ok: false, status: 410, error: 'The camera is only open during the event.' }
  if (data.length > MAX_SHOT_BYTES || !looksLikeJpeg(data)) return { ok: false, status: 400, error: 'Something went wrong with that photo.' }
  const full: SaveResult = { ok: false, status: 409, error: "That's the whole roll." }
  if ((await countShots(payload, ticket.id)) >= SHOTS_PER_ROLL) return full

  let shot: Shot
  try {
    shot = await payload.create({
      collection: 'shots',
      data: { event: ticket.event.id, ticket: ticket.id, status: 'new', sendKey, developsAt: developsAt(ticket.event).toISOString() },
      // A name nobody can guess: the file's address is all it takes to open a photo that's on the site.
      file: { data: Buffer.from(data), mimetype: 'image/jpeg', name: `${crypto.randomUUID()}.jpg`, size: data.length },
      overrideAccess: true,
    })
  } catch (err) {
    // The same photo arriving twice at once: the unique key let one in.
    if ((await already()).totalDocs) return { ok: true, taken: await countShots(payload, ticket.id) }
    throw err
  }
  // Two phones on one ticket can both see room for the last shot, so look again now it's saved.
  const { docs } = await payload.find({ collection: 'shots', where: mine(ticket.id), sort: 'id', limit: 100, depth: 0, select: {}, overrideAccess: true })
  const place = docs.findIndex((d) => d.id === shot.id)
  if (place >= SHOTS_PER_ROLL) {
    await payload.delete({ collection: 'shots', id: shot.id, overrideAccess: true })
    return full
  }
  return { ok: true, taken: Math.min(docs.length, SHOTS_PER_ROLL) }
}

/** Photos the team picked for an event's page. */
export async function sharedShots(payload: Payload, event: number, now = new Date()): Promise<Shot[]> {
  if (!(await isFeatureOn(payload, 'nightCamera'))) return []
  const { docs } = await payload.find({
    collection: 'shots',
    where: { and: [{ event: { equals: event } }, { status: { equals: 'shared' } }, { developsAt: { less_than_equal: now.toISOString() } }] },
    sort: 'id',
    limit: 60,
    depth: 0,
    overrideAccess: true,
  })
  return docs
}
