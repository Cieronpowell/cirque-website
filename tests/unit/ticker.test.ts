import { describe, expect, it } from 'vitest'

import { tickerItems } from '@/lib/ticker'

describe('tickerItems', () => {
  it('lists each show with its Whistler date, then the sign-up nudge', () => {
    // Late on the 26th in Whistler is already the 27th in UTC (holds at UTC-7 or UTC-8).
    expect(tickerItems([{ title: 'Cirque Takeover', date: '2026-12-27T06:00:00Z' }])).toEqual([
      'Cirque Takeover · SAT 26 DEC',
      'Sign up for presale',
    ])
  })
  it('still has something to scroll with no shows booked', () => {
    expect(tickerItems([])).toEqual(['Sign up for presale'])
  })
})
