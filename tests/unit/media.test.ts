import { describe, expect, it } from 'vitest'

import { mediaOf } from '@/lib/media'

describe('mediaOf', () => {
  it('returns null for missing or unpopulated uploads', () => {
    expect(mediaOf(null)).toBeNull()
    expect(mediaOf(undefined)).toBeNull()
    expect(mediaOf(5)).toBeNull()
  })
  it('returns url and alt for a populated upload', () => {
    const m = { id: 1, alt: 'Crowd', url: '/api/media/file/a.jpg', width: 10, height: 5, updatedAt: '', createdAt: '' }
    expect(mediaOf(m)).toEqual({ url: '/api/media/file/a.jpg', alt: 'Crowd', width: 10, height: 5 })
  })
})
