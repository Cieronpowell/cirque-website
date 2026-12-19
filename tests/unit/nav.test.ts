import { describe, expect, it } from 'vitest'

import { isActive } from '@/components/SiteHeader'

describe('isActive', () => {
  it('marks Home only on the homepage', () => {
    expect(isActive('/', '/')).toBe(true)
    expect(isActive('/events', '/')).toBe(false)
  })
  it('marks a section on its own page and sub pages', () => {
    expect(isActive('/events', '/events')).toBe(true)
    expect(isActive('/events/cirque-festival', '/events')).toBe(true)
    expect(isActive('/eventsx', '/events')).toBe(false)
  })
})
