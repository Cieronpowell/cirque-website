import type { Payload } from 'payload'

import type { Event, Order, TicketTier } from '@/payload-types'
import { isTicketCode } from '../ticketing/codes'
import { getTicketingSettings } from '../ticketing/service'
import { placeOf } from '../venues'
import { passImages } from './images'
import { ticketPass } from './pass'
import { buildPkpass } from './pkpass'
import type { WalletSigner } from './signer'

/** The signed pass for a ticket code, or null unless the ticket can still be used to get in. */
export async function walletPassFor(payload: Payload, code: string, signer: WalletSigner, now = new Date()) {
  if (!isTicketCode(code)) return null
  const { docs } = await payload.find({
    collection: 'tickets',
    where: { and: [{ code: { equals: code } }, { status: { equals: 'valid' } }] },
    limit: 1,
    // 2 so the event's venue comes with it.
    depth: 2,
    overrideAccess: true,
  })
  const ticket = docs[0]
  if (!ticket) return null
  const event = ticket.event as Event
  const place = placeOf(event)
  const settings = await getTicketingSettings(payload)
  const pass = ticketPass({
    passTypeId: signer.passTypeId,
    teamId: signer.teamId,
    code: ticket.code,
    tierName: (ticket.tier as TicketTier).name,
    holderName: ticket.holderName,
    orderNumber: (ticket.order as Order).orderNumber,
    event: {
      title: event.title,
      date: event.date,
      endDate: event.endDate,
      venue: place.name,
      address: place.venue?.address,
      city: place.city,
    },
    refundPolicy: settings.refundPolicy,
    supportEmail: settings.supportEmail,
  })
  return buildPkpass(pass, passImages(), signer, now)
}
