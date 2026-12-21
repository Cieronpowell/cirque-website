import { describe, expect, it } from 'vitest'

import { currentTier, groupByMonth, isPastEvent } from '@/lib/eventDisplay'

describe('groupByMonth', () => {
  it('groups by the Whistler date, not the UTC one', () => {
    const events = [
      // Late on 31 Dec in Whistler, already January in UTC (holds at UTC-7 or UTC-8).
      { id: 1, date: '2027-01-01T06:30:00Z' },
      { id: 2, date: '2027-01-16T05:00:00Z' },
      { id: 3, date: '2027-02-06T06:00:00Z' },
    ]
    expect(groupByMonth(events).map((g) => [g.label, g.events.map((e) => e.id)])).toEqual([
      ['December 2026', [1]],
      ['January 2027', [2]],
      ['February 2027', [3]],
    ])
  })
  it('returns no groups for no events', () => {
    expect(groupByMonth([])).toEqual([])
  })
})

describe('currentTier', () => {
  it('picks the first tier on sale', () => {
    expect(
      currentTier([
        { name: 'Early bird', price: 20, state: 'sold-out' },
        { name: 'Tier 2', price: 25, state: 'on-sale' },
        { name: 'Final', price: 30, state: 'locked' },
      ]),
    ).toEqual({ name: 'Tier 2', price: 25 })
  })
  it('says sold out when every tier is gone', () => {
    expect(currentTier([{ name: 'Early bird', price: 20, state: 'sold-out' }, { name: 'Door', price: 30, state: 'ended' }])).toBe('sold-out')
  })
  it('has nothing to show before tickets go on sale', () => {
    expect(currentTier([{ name: 'Early bird', price: 20, state: 'not-yet' }])).toBeNull()
    expect(currentTier([])).toBeNull()
  })
})

describe('isPastEvent', () => {
  it('is true only once the start time has passed', () => {
    const now = new Date('2026-12-21T12:00:00Z')
    expect(isPastEvent('2026-12-21T11:59:00Z', now)).toBe(true)
    expect(isPastEvent('2026-12-21T12:01:00Z', now)).toBe(false)
  })
})
