import { describe, expect, it } from 'vitest'

import { checkPromo, normalizePromoCode, type PromoCodeDoc } from '@/lib/ticketing/promo'

const base: PromoCodeDoc = { code: 'CIRQUE10', discountType: 'percent', amount: 10, active: true }
const ctx = { eventId: 1, tierIds: [10], used: 0, now: new Date('2027-01-10T12:00:00Z') }

describe('normalizePromoCode', () => {
  it('trims and uppercases', () => expect(normalizePromoCode(' cirque10 ')).toBe('CIRQUE10'))
  it.each([undefined, 3, '', 'a', 'has space', 'x'.repeat(41), 'emoji🎪'])('rejects %s', (v) =>
    expect(normalizePromoCode(v)).toBeNull(),
  )
})

describe('checkPromo', () => {
  it('accepts a plain active code', () => expect(checkPromo(base, ctx)).toEqual({ ok: true }))

  it('rejects inactive, early and expired codes', () => {
    expect(checkPromo({ ...base, active: false }, ctx).ok).toBe(false)
    expect(checkPromo({ ...base, validFrom: '2027-02-01T00:00:00Z' }, ctx).ok).toBe(false)
    expect(checkPromo({ ...base, validUntil: '2027-01-01T00:00:00Z' }, ctx).ok).toBe(false)
  })

  it('enforces the use limit, with 0 meaning unlimited', () => {
    expect(checkPromo({ ...base, maxUses: 5 }, { ...ctx, used: 5 }).ok).toBe(false)
    expect(checkPromo({ ...base, maxUses: 5 }, { ...ctx, used: 4 }).ok).toBe(true)
    expect(checkPromo({ ...base, maxUses: 0 }, { ...ctx, used: 99 }).ok).toBe(true)
  })

  it('limits codes to events and tiers, accepting ids or populated docs', () => {
    expect(checkPromo({ ...base, events: [2] }, ctx).ok).toBe(false)
    expect(checkPromo({ ...base, events: [{ id: 1 }] }, ctx).ok).toBe(true)
    expect(checkPromo({ ...base, tiers: [11] }, ctx).ok).toBe(false)
    expect(checkPromo({ ...base, tiers: ['10', 11] }, { ...ctx, tierIds: [10, 11] }).ok).toBe(true)
    expect(checkPromo({ ...base, tiers: [10] }, { ...ctx, tierIds: [10, 11] }).ok).toBe(false)
  })
})
