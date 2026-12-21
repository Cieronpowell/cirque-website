import { describe, expect, it } from 'vitest'

import { eventDateParts, eventLocation, formatEventDateTime, formatPrice, wallTimeToIso } from '@/lib/format'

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

describe('wallTimeToIso', () => {
  const whistlerClock = (iso: string) =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Vancouver',
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
      .format(new Date(iso))
      .replace(', ', 'T')

  it('reads the typed time as Whistler time, whatever zone the browser is in', () => {
    const before = process.env.TZ
    try {
      for (const zone of ['Asia/Tokyo', 'Europe/London', 'America/Vancouver', 'UTC']) {
        process.env.TZ = zone
        for (const local of ['2027-01-16T22:00', '2027-07-03T21:30', '2026-03-08T02:30']) {
          const iso = wallTimeToIso(local)
          // 02:30 on a spring-forward night may not exist; it then lands within the hour.
          if (local === '2026-03-08T02:30') expect(whistlerClock(iso)).toMatch(/^2026-03-08T0[23]:30$/)
          else expect(whistlerClock(iso)).toBe(local)
        }
      }
    } finally {
      process.env.TZ = before
    }
  })

  it('returns nothing for an empty or unreadable value', () => {
    expect(wallTimeToIso('')).toBe('')
    expect(wallTimeToIso('soon')).toBe('')
  })
})
