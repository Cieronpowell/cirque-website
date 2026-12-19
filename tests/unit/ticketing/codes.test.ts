import { describe, expect, it } from 'vitest'

import { isTicketCode, newAccessToken, newOrderNumber, newTicketCode, randomCode } from '@/lib/ticketing/codes'

describe('codes', () => {
  it('makes codes of the right length from an unambiguous alphabet', () => {
    const c = randomCode(200)
    expect(c).toHaveLength(200)
    expect(c).toMatch(/^[A-HJKMNP-Z2-9]+$/)
  })

  it('makes order numbers, ticket codes and tokens', () => {
    expect(newOrderNumber()).toMatch(/^CQ-[A-Z2-9]{6}$/)
    expect(isTicketCode(newTicketCode())).toBe(true)
    expect(newAccessToken()).toHaveLength(32)
  })

  it('does not repeat ticket codes', () => {
    const set = new Set(Array.from({ length: 2000 }, newTicketCode))
    expect(set.size).toBe(2000)
  })

  it('rejects anything that is not a ticket code', () => {
    expect(isTicketCode('short')).toBe(false)
    expect(isTicketCode('O'.repeat(20))).toBe(false)
    expect(isTicketCode(42)).toBe(false)
  })
})
