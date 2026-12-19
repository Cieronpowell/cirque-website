import { describe, expect, it } from 'vitest'

import { isAdminUser, isDoorUser } from '@/lib/ticketing/access'

describe('roles', () => {
  it('treats only the admin role as an admin', () => {
    expect(isAdminUser({ role: 'admin' })).toBe(true)
    expect(isAdminUser({ role: 'door' })).toBe(false)
    expect(isAdminUser({ role: null })).toBe(false)
    expect(isAdminUser({ role: 'manager' })).toBe(false)
    expect(isAdminUser({})).toBe(false)
    expect(isAdminUser(null)).toBe(false)
  })

  it('knows door staff', () => {
    expect(isDoorUser({ role: 'door' })).toBe(true)
    expect(isDoorUser({ role: 'admin' })).toBe(false)
    expect(isDoorUser(undefined)).toBe(false)
  })
})
