import { describe, expect, it } from 'vitest'

import { currentTier, groupByMonth, monthHeading } from '@/lib/eventDisplay'

describe('monthHeading', () => {
  it('adds the year only when it is not this year', () => {
    const now = new Date('2026-12-22T20:00:00Z')
    expect(monthHeading('December 2026', now)).toBe('December')
    expect(monthHeading('January 2027', now)).toBe('January 2027')
  })
  it('goes by the year in Whistler', () => {
    // Already 2027 in UTC, still New Year's Eve in Whistler.
    expect(monthHeading('December 2026', new Date('2027-01-01T05:00:00Z'))).toBe('December')
  })
})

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
    // Sales simply closed (e.g. at doors) is not "sold out".
    expect(currentTier([{ name: 'Door', price: 30, state: 'ended' }])).toBeNull()
  })
  it('has nothing to show before tickets go on sale', () => {
    expect(currentTier([{ name: 'Early bird', price: 20, state: 'not-yet' }])).toBeNull()
    expect(currentTier([])).toBeNull()
  })
})
