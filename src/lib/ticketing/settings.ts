import type { Payload } from 'payload'

import { DEFAULT_REFUND_POLICY } from '../../globals/TicketingSettings'
import { DEFAULT_CARD_SIZE, MIN_CARD_SIZE } from '../stamps/card'
import { toCents } from './money'

/** Whole and at least `min`, or null when it's empty or 0. */
const whole = (n: number | null | undefined, min = 1) => (n ? Math.max(min, Math.floor(n)) : null)

export async function getTicketingSettings(payload: Payload) {
  const s = await payload.findGlobal({ slug: 'ticketing-settings', overrideAccess: true })
  return {
    bookingFeePerTicket: toCents(s.bookingFee ?? 0),
    maxTicketsPerOrder: s.maxTicketsPerOrder || 10,
    holdMinutes: s.holdMinutes || 10,
    supportEmail: s.supportEmail || null,
    gstEnabled: Boolean(s.gst?.enabled),
    gstRate: s.gst?.rate ?? 5,
    gstNumber: s.gst?.number || null,
    passOn: { ownerPaysFee: s.passOn?.cardFee !== 'cirque', offerHours: s.passOn?.offerHours || 12 },
    stamps: {
      size: whole(s.stampCard?.size, MIN_CARD_SIZE) ?? DEFAULT_CARD_SIZE,
      /** A code of their own, made by the site. */
      promo: s.stampCard?.promoPercent ? { percent: s.stampCard.promoPercent, tickets: whole(s.stampCard.promoTickets) } : null,
      /** Something door staff hand over. */
      reward: s.stampCard?.reward?.trim() || null,
    },
    crewReward: s.crewReward?.text?.trim() ? { size: s.crewReward.size || 6, text: s.crewReward.text.trim() } : null,
    refundPolicy: s.refundPolicy?.trim() || DEFAULT_REFUND_POLICY,
  }
}
