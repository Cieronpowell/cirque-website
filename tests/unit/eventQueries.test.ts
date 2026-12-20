import { describe, expect, it } from 'vitest'

import { featuredFirst, hasEnded, pastWhere, upcomingCutoff, upcomingWhere } from '@/lib/eventQueries'

describe('upcomingCutoff', () => {
  it('is six hours before now, whatever the server time zone', () => {
    // 23:00 Vancouver (PST) = 07:00 UTC next day
    expect(upcomingCutoff(new Date('2027-01-18T07:00:00Z'))).toBe('2027-01-18T01:00:00.000Z')
  })

  it('keeps a show that started at 10 pm upcoming until 4 am the next morning, Vancouver time', () => {
    const show = Date.parse('2027-01-17T22:00:00-08:00')
    const at = (local: string) => Date.parse(upcomingCutoff(new Date(local)))
    expect(at('2027-01-18T01:00:00-08:00') <= show).toBe(true) // 1 am: still on
    expect(at('2027-01-18T04:30:00-08:00') <= show).toBe(false) // 4:30 am: past
  })

  it('handles the daylight saving change', () => {
    // 2027-03-14 02:00 PST -> PDT. 06:00 PDT is 13:00 UTC; minus 6h is 07:00 UTC.
    expect(upcomingCutoff(new Date('2027-03-14T06:00:00-07:00'))).toBe('2027-03-14T07:00:00.000Z')
  })
})

describe('upcomingWhere / pastWhere', () => {
  const now = new Date('2027-01-18T12:00:00Z')
  it('uses the end date when there is one, and the start date otherwise', () => {
    const w = JSON.stringify(upcomingWhere(now))
    expect(w).toContain('"endDate":{"greater_than_equal":"2027-01-18T06:00:00.000Z"}')
    expect(w).toContain('"endDate":{"exists":false}')
    expect(w).toContain('"date":{"greater_than_equal":"2027-01-18T06:00:00.000Z"}')
  })
  it('past is the mirror image of upcoming', () => {
    const w = JSON.stringify(pastWhere(now))
    expect(w).toContain('"endDate":{"less_than":"2027-01-18T06:00:00.000Z"}')
    expect(w).toContain('"date":{"less_than":"2027-01-18T06:00:00.000Z"}')
  })
})

describe('featuredFirst', () => {
  it('puts featured events first, each group in date order', () => {
    const out = featuredFirst([
      { id: 'a', date: '2027-01-01', featured: false },
      { id: 'b', date: '2027-03-01', featured: true },
      { id: 'c', date: '2027-02-01', featured: true },
      { id: 'd', date: '2026-12-31' },
    ])
    expect(out.map((e) => e.id)).toEqual(['c', 'b', 'd', 'a'])
  })
})

describe('hasEnded', () => {
  const now = new Date('2026-06-01T12:00:00.000Z')
  it('uses the end date when there is one, with the same 6-hour grace as the event lists', () => {
    expect(hasEnded({ date: '2026-06-01T05:59:00.000Z' }, now)).toBe(true)
    expect(hasEnded({ date: '2026-06-01T06:00:00.000Z' }, now)).toBe(false)
    expect(hasEnded({ date: '2026-05-30T20:00:00.000Z', endDate: '2026-06-01T08:00:00.000Z' }, now)).toBe(false)
    expect(hasEnded({ date: '2026-05-30T20:00:00.000Z', endDate: '2026-06-01T04:00:00.000Z' }, now)).toBe(true)
    expect(hasEnded({ date: '2026-05-30T20:00:00.000Z', endDate: null }, now)).toBe(true)
  })
})
