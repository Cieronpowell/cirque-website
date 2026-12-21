import { describe, expect, it } from 'vitest'

import { validateEndDate, validateLink, validateTicketLimit, validateUrl } from '@/lib/validators'

describe('validateUrl', () => {
  it.each(['', null, undefined, 'https://tickets.example.com/x', 'http://a.ca'])('accepts %s', (v) => {
    expect(validateUrl(v)).toBe(true)
  })
  it.each(['javascript:alert(1)', 'tickets.example.com', 'ftp://a.ca', 42])('rejects %s', (v) => {
    expect(validateUrl(v)).toEqual(expect.any(String))
  })
})

describe('validateLink', () => {
  it('accepts site paths and web addresses', () => {
    expect(validateLink('/events?category=festival')).toBe(true)
    expect(validateLink('https://instagram.com/x')).toBe(true)
  })
  it('rejects protocol-relative and bare text', () => {
    expect(validateLink('//evil.com')).toEqual(expect.any(String))
    expect(validateLink('events')).toEqual(expect.any(String))
  })
})

describe('validateEndDate', () => {
  it('allows an empty end or an end after the start', () => {
    expect(validateEndDate(null, '2027-01-01')).toBe(true)
    expect(validateEndDate('2027-01-02', '2027-01-01')).toBe(true)
  })
  it('rejects an end before the start', () => {
    expect(validateEndDate('2026-12-31', '2027-01-01')).toEqual(expect.any(String))
  })
})

describe('validateTicketLimit', () => {
  it.each([null, undefined, 1, 4])('accepts %s', (v) => {
    expect(validateTicketLimit(v)).toBe(true)
  })
  it.each([0, -1, 1.5, NaN, '2'])('rejects %s', (v) => {
    expect(validateTicketLimit(v)).toEqual(expect.any(String))
  })
})
