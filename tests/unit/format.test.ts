import { describe, expect, it } from 'vitest'

import { eventDateParts, eventLocation, formatEventDateTime, formatPrice } from '@/lib/format'

describe('eventDateParts', () => {
  it('splits a date into weekday, month and day in Whistler time', () => {
    expect(eventDateParts('2027-02-06T22:00:00-08:00')).toEqual({ weekday: 'SAT', month: 'FEB', day: '06', year: '2027' })
  })

  it('uses Whistler time, not UTC, near midnight', () => {
    // 05:00 UTC on the 18th is still 21:00 on the 17th in Vancouver.
    expect(eventDateParts('2027-01-18T05:00:00Z').day).toBe('17')
    // New Year's Eve late night in Whistler is still the old year.
    expect(eventDateParts('2027-01-01T06:30:00Z').year).toBe('2026')
  })
})

describe('formatEventDateTime', () => {
  it('includes the weekday, date and time', () => {
    const s = formatEventDateTime('2027-03-13T16:00:00-07:00')
    expect(s).toContain('Saturday')
    expect(s).toContain('March 13')
    expect(s).toMatch(/4:00/)
  })
})

describe('formatPrice', () => {
  it('formats CAD amounts', () => {
    expect(formatPrice(40)).toBe('$40.00')
  })
  it('returns null when there is no price', () => {
    expect(formatPrice(null)).toBeNull()
    expect(formatPrice(undefined)).toBeNull()
  })
})

describe('eventLocation', () => {
  it('joins venue and city', () => {
    expect(eventLocation('The GLC', 'Whistler, BC')).toBe('The GLC • Whistler, BC')
  })
  it('skips empty parts', () => {
    expect(eventLocation('', 'Whistler, BC')).toBe('Whistler, BC')
    expect(eventLocation(null, null)).toBe('')
  })
})
