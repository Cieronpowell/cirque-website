export type TierLike = {
  id: number | string
  name: string
  price: number
  capacity: number
  sortOrder?: number | null
  salesStart?: string | null
  salesEnd?: string | null
  active?: boolean | null
  description?: string | null
}

export type TierState = 'on-sale' | 'sold-out' | 'not-yet' | 'ended' | 'locked'

export type TierAvailability<T extends TierLike = TierLike> = T & {
  taken: number
  remaining: number
  state: TierState
}

/**
 * Decides which tiers fans can buy now. Tiers sell in `sortOrder`: a later tier stays locked
 * until every earlier tier in its sale window has sold out. Tiers with the same `sortOrder`
 * (e.g. GA and VIP) sell side by side.
 */
export function tierAvailability<T extends TierLike>(
  tiers: T[],
  taken: Record<string, number>,
  ctx: { now: Date; eventStart?: string | null },
): TierAvailability<T>[] {
  const sorted = tiers.filter((t) => t.active !== false).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))

  const base = sorted.map((t) => {
    const used = taken[String(t.id)] ?? 0
    const remaining = Math.max(0, t.capacity - used)
    const end = t.salesEnd ?? ctx.eventStart
    let state: TierState = 'on-sale'
    if (t.salesStart && new Date(t.salesStart) > ctx.now) state = 'not-yet'
    else if (end && new Date(end) <= ctx.now) state = 'ended'
    else if (remaining === 0) state = 'sold-out'
    return { ...t, taken: used, remaining, state }
  })

  return base.map((t) => {
    if (t.state !== 'on-sale') return t
    const earlierOpen = base.some(
      (o) => (o.sortOrder ?? 0) < (t.sortOrder ?? 0) && o.state === 'on-sale',
    )
    return earlierOpen ? { ...t, state: 'locked' as const } : t
  })
}
