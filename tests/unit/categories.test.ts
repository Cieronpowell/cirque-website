import { describe, expect, it } from 'vitest'

import { EVENT_CATEGORIES } from '@/collections/Events'
import { defaultCategories } from '@/lib/defaults'

describe('homepage category cards', () => {
  it('use the current names, in order', () => {
    expect(defaultCategories.map((c) => c.title)).toEqual([
      'Underground Events',
      'Summer Series',
      'Guest DJs',
      'Pop Ups',
    ])
  })

  it('each link to a real event category filter', () => {
    const values: string[] = EVENT_CATEGORIES.map((c) => c.value)
    for (const card of defaultCategories) {
      const category = new URL(card.link ?? '', 'https://x.test').searchParams.get('category')
      expect(values).toContain(category)
    }
  })

  it('label event categories with the same names as the cards', () => {
    expect(EVENT_CATEGORIES.map((c) => c.label)).toEqual(defaultCategories.map((c) => c.title))
  })
})
