import { describe, expect, it } from 'vitest'

import { buyerKey, buyerSearch, limitError } from '@/lib/ticketing/buyer'

describe('buyerKey', () => {
  it('treats addresses that reach the same inbox as one person', () => {
    expect(buyerKey(' Ada+Friend@Example.com ')).toBe('ada@example.com')
    expect(buyerKey('a.d.a+2@gmail.com')).toBe('ada@gmail.com')
    expect(buyerKey('ada@googlemail.com')).toBe('ada@gmail.com')
  })
  it('keeps dots that matter outside Gmail', () => {
    expect(buyerKey('a.da@example.com')).toBe('a.da@example.com')
    expect(buyerKey('+ada@example.com')).toBe('+ada@example.com')
  })
})

describe('buyerSearch', () => {
  it('finds every spelling of an address, in short enough text for D1', () => {
    expect(buyerSearch('Ada_L+2@example.com')).toEqual(['ada_l'])
    expect(buyerSearch('a.d.a@googlemail.com')).toEqual(['@gmail.com', '@googlemail.com'])
    expect(buyerSearch(`${'x'.repeat(64)}@example.com`)).toEqual(['x'.repeat(16)])
  })
})

describe('limitError', () => {
  const early = { name: 'Early bird', maxPerBuyer: 2 }
  it('allows up to the limit, counting tickets they already have', () => {
    expect(limitError(early, 2, 0)).toBeNull()
    expect(limitError(early, 1, 1)).toBeNull()
  })
  it('says why when it is over', () => {
    expect(limitError(early, 3, 0)).toBe('Early bird is limited to 2 per person.')
    expect(limitError(early, 1, 2)).toBe('Early bird is limited to 2 per person, and this email already has 2.')
  })
  it('has no limit when blank', () => {
    expect(limitError({ name: 'GA', maxPerBuyer: null }, 50, 50)).toBeNull()
    expect(limitError({ name: 'GA' }, 50, 50)).toBeNull()
  })
})
