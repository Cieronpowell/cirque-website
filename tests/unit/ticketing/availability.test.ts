import { describe, expect, it } from 'vitest'

import { tierAvailability, type TierLike } from '@/lib/ticketing/availability'

const now = new Date('2027-01-10T12:00:00Z')
const tier = (id: number, sortOrder: number, extra: Partial<TierLike> = {}): TierLike => ({
  id,
  name: `T${id}`,
  price: 20,
  capacity: 100,
  sortOrder,
  ...extra,
})

const states = (r: Array<{ id: number | string; state: string }>) => Object.fromEntries(r.map((t) => [t.id, t.state]))

describe('tierAvailability', () => {
  it('opens the first tier and locks later ones until it sells out', () => {
    const tiers = [tier(2, 2), tier(1, 1), tier(3, 3)]
    expect(states(tierAvailability(tiers, {}, { now }))).toEqual({ 1: 'on-sale', 2: 'locked', 3: 'locked' })
    expect(states(tierAvailability(tiers, { 1: 100 }, { now }))).toEqual({ 1: 'sold-out', 2: 'on-sale', 3: 'locked' })
  })

  it('sells tiers with the same order side by side', () => {
    expect(states(tierAvailability([tier(1, 1), tier(2, 1)], {}, { now }))).toEqual({ 1: 'on-sale', 2: 'on-sale' })
  })

  it('opens the next tier alongside one with a per-person limit, but no further', () => {
    const tiers = [tier(1, 1, { maxPerBuyer: 1 }), tier(2, 2), tier(3, 3)]
    expect(states(tierAvailability(tiers, {}, { now }))).toEqual({ 1: 'on-sale', 2: 'on-sale', 3: 'locked' })
    // An unlimited tier before it still holds everything back.
    expect(states(tierAvailability([tier(1, 1), tier(2, 2, { maxPerBuyer: 1 }), tier(3, 3)], {}, { now }))).toEqual({
      1: 'on-sale',
      2: 'locked',
      3: 'locked',
    })
  })

  it('respects sale windows and the event start', () => {
    const r = tierAvailability(
      [tier(1, 1, { salesEnd: '2027-01-01T00:00:00Z' }), tier(2, 2), tier(3, 3, { salesStart: '2027-02-01T00:00:00Z' })],
      {},
      { now },
    )
    expect(states(r)).toEqual({ 1: 'ended', 2: 'on-sale', 3: 'not-yet' })
    expect(states(tierAvailability([tier(1, 1)], {}, { now, eventStart: '2027-01-10T11:00:00Z' }))).toEqual({ 1: 'ended' })
  })

  it('reports what is left and hides inactive tiers', () => {
    const r = tierAvailability([tier(1, 1), tier(2, 1, { active: false })], { 1: 40 }, { now })
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ taken: 40, remaining: 60 })
    expect(tierAvailability([tier(1, 1)], { 1: 120 }, { now })[0].remaining).toBe(0)
  })
})
