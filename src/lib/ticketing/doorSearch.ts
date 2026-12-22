import type { Payload } from 'payload'

import type { Order, TicketTier } from '@/payload-types'

/** What door staff see for one ticket. Never the QR code or the full email address. */
export type DoorTicket = {
  id: string
  name: string
  email: string
  tier: string
  status: 'valid' | 'checked-in' | 'void'
}

const MAX_RESULTS = 20
export const MIN_QUERY = 2

/** Enough to check against what the person says, without putting addresses on staff phones. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@')
  return at < 1 ? '' : `${email[0]}•••${email.slice(at)}`
}

/** Trims, and drops % so it can't be used to match everyone. Null when too short to search. */
export function cleanQuery(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const q = value.replace(/%/g, '').replace(/\s+/g, ' ').trim().slice(0, 100)
  return q.replace(/[^\p{L}\p{N}]/gu, '').length >= MIN_QUERY ? q : null
}

/** Finds one event's tickets by name, email or order number, for someone without their QR code. */
export async function searchDoorTickets(
  payload: Payload,
  input: { eventId: string; query: string },
): Promise<{ tickets: DoorTicket[]; more: boolean }> {
  const { docs, hasNextPage } = await payload.find({
    collection: 'tickets',
    where: {
      and: [
        { event: { equals: input.eventId } },
        {
          or: [
            { status: { in: ['valid', 'checked-in'] } },
            // Refunded or voided by an admin, so staff can explain it. An abandoned checkout leaves
            // void tickets too, but nobody paid for those: they would only bury the real ones.
            { and: [{ status: { equals: 'void' } }, { 'order.status': { in: ['paid', 'comp', 'refunded'] } }] },
          ],
        },
        {
          or: [
            { holderName: { contains: input.query } },
            { 'order.buyerName': { contains: input.query } },
            { 'order.buyerEmail': { contains: input.query } },
            { 'order.orderNumber': { contains: input.query } },
          ],
        },
      ],
    },
    sort: ['holderName', 'id'],
    limit: MAX_RESULTS,
    depth: 1,
    overrideAccess: true,
  })
  return {
    more: hasNextPage,
    tickets: docs.map((t) => ({
      id: String(t.id),
      name: t.holderName ?? (t.order as Order)?.buyerName ?? 'Guest',
      email: maskEmail((t.order as Order)?.buyerEmail ?? ''),
      tier: (t.tier as TicketTier)?.name ?? '',
      status: t.status as DoorTicket['status'],
    })),
  }
}
