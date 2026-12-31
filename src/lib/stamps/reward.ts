/** The promo code a full stamp card earns. `tickets` is how many it covers in one order; null is all of them. */
export type StampPromo = { percent: number; tickets: number | null }

export function promoWords({ percent, tickets }: StampPromo, whose: 'your' | 'their' = 'your') {
  if (tickets === 1) return `${percent}% off ${whose} next ticket`
  return tickets ? `${percent}% off up to ${tickets} tickets in ${whose} next order` : `${percent}% off ${whose} next order`
}

/** Everything a full card gets, as the end of "Fill it and you get …". Null when there is nothing. */
export const rewardWords = (stamps: { promo: StampPromo | null; reward: string | null }) =>
  [stamps.promo && promoWords(stamps.promo), stamps.reward].filter(Boolean).join(', and ') || null
