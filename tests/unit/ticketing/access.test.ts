import { describe, expect, it } from 'vitest'

import { isAdminUser, isDoorUser, isSuperAdmin } from '@/lib/ticketing/access'

describe('roles', () => {
  it('lets super admins do everything admins do, but not the other way round', () => {
    expect(isAdminUser({ role: 'superadmin' })).toBe(true)
    expect(isSuperAdmin({ role: 'superadmin' })).toBe(true)
    expect(isSuperAdmin({ role: 'admin' })).toBe(false)
    expect(isSuperAdmin({ role: 'door' })).toBe(false)
    expect(isSuperAdmin(null)).toBe(false)
  })

  it('treats only the admin roles as an admin', () => {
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
