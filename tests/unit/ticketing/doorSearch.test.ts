import { describe, expect, it } from 'vitest'

import { cleanQuery, maskEmail } from '@/lib/ticketing/doorSearch'

describe('door search helpers', () => {
  it('hides most of an email address', () => {
    expect(maskEmail('sam.fan@example.com')).toBe('s•••@example.com')
    expect(maskEmail('')).toBe('')
    expect(maskEmail('@example.com')).toBe('')
  })

  it.each([
    ['  sam   fan ', 'sam fan'],
    ['sam@example.com', 'sam@example.com'],
    ['Zoë', 'Zoë'],
    ['李娜', '李娜'],
    ['b', null],
    ['%%%', null],
    ['__', null],
    ['@.', null],
    [undefined, null],
    [{ like: 'x' }, null],
  ])('cleans %j to %j', (input, expected) => expect(cleanQuery(input)).toBe(expected))
})
