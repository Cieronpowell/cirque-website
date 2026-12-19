export type PromoCodeDoc = {
  code: string
  active?: boolean | null
  discountType: 'percent' | 'fixed'
  amount: number
  maxUses?: number | null
  validFrom?: string | null
  validUntil?: string | null
  /** Ids of events the code works for. Empty means every event. */
  events?: Array<number | string | { id: number | string }> | null
  /** Ids of tiers the code works for. Empty means every tier. */
  tiers?: Array<number | string | { id: number | string }> | null
}

export type PromoCheck = { ok: true } | { ok: false; reason: string }

export function normalizePromoCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const code = raw.trim().toUpperCase()
  return /^[A-Z0-9_-]{2,40}$/.test(code) ? code : null
}

const idOf = (v: number | string | { id: number | string }) =>
  String(typeof v === 'object' ? v.id : v)

/** Checks a promo code against an order. `used` is how many paid or held orders already used it. */
export function checkPromo(
  promo: PromoCodeDoc,
  ctx: { eventId: number | string; tierIds: Array<number | string>; used: number; now?: Date },
): PromoCheck {
  const now = ctx.now ?? new Date()
  if (promo.active === false) return { ok: false, reason: 'That code is no longer active.' }
  if (promo.validFrom && new Date(promo.validFrom) > now)
    return { ok: false, reason: "That code isn't active yet." }
  if (promo.validUntil && new Date(promo.validUntil) < now)
    return { ok: false, reason: 'That code has expired.' }
  if (promo.maxUses != null && promo.maxUses > 0 && ctx.used >= promo.maxUses)
    return { ok: false, reason: 'That code has been fully used.' }
  if (promo.events?.length && !promo.events.map(idOf).includes(String(ctx.eventId)))
    return { ok: false, reason: "That code doesn't work for this event." }
  if (promo.tiers?.length) {
    const allowed = promo.tiers.map(idOf)
    if (!ctx.tierIds.every((t) => allowed.includes(String(t))))
      return { ok: false, reason: "That code doesn't work for the tickets you picked." }
  }
  return { ok: true }
}
