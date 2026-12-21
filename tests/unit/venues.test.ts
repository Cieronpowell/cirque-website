import { describe, expect, it } from 'vitest'

import { locationOf, mapLinkOf, placeOf, planVenues, venueKey, venueOf } from '@/lib/venues'

const glc = { id: 7, name: 'The GLC', slug: 'the-glc', city: 'Whistler, BC', address: '4290 Mountain Square' }

describe('venueOf', () => {
  it('returns the venue only when the relationship is populated', () => {
    expect(venueOf(glc)).toBe(glc)
    expect(venueOf(7)).toBeNull()
    expect(venueOf(null)).toBeNull()
    expect(venueOf(undefined)).toBeNull()
  })
})

describe('placeOf and locationOf', () => {
  it("uses the venue's city before the event's", () => {
    expect(placeOf({ venue: glc, city: 'Pemberton' })).toMatchObject({ name: 'The GLC', city: 'Whistler, BC' })
    expect(locationOf({ venue: glc, city: 'Pemberton' })).toBe('The GLC • Whistler, BC')
  })

  it("falls back to the event's city when the venue has none, or there is no venue", () => {
    expect(locationOf({ venue: { ...glc, city: ' ' }, city: 'Pemberton' })).toBe('The GLC • Pemberton')
    expect(locationOf({ venue: null, city: 'Whistler, BC' })).toBe('Whistler, BC')
    expect(locationOf({ venue: 7, city: 'Whistler, BC' })).toBe('Whistler, BC')
    expect(locationOf({})).toBe('')
  })
})

describe('mapLinkOf', () => {
  it('prefers the map link the team entered', () => {
    expect(mapLinkOf({ ...glc, mapUrl: ' https://maps.example.com/glc ' })).toBe('https://maps.example.com/glc')
  })

  it('otherwise searches the map for name, address and city', () => {
    const url = new URL(mapLinkOf(glc)!)
    expect(url.hostname).toBe('www.google.com')
    expect(url.searchParams.get('query')).toBe('The GLC, 4290 Mountain Square, Whistler, BC')
  })

  it('gives nothing to search for a venue with no name or address', () => {
    expect(mapLinkOf({ name: ' ', address: null, city: null })).toBeNull()
  })
})

describe('planVenues (old venue text to records)', () => {
  it('makes one venue per name, ignoring case and spacing, named as first written', () => {
    const plan = planVenues([
      { venue: 'The GLC', city: 'Whistler, BC' },
      { venue: ' the  glc ', city: 'Whistler, BC' },
      { venue: 'Village Square', city: 'Whistler, BC' },
    ])
    expect(plan.map((v) => v.name)).toEqual(['The GLC', 'Village Square'])
    expect(plan[0]).toMatchObject({ key: venueKey('THE GLC'), slug: 'the-glc' })
  })

  it('skips blank venues', () => {
    expect(planVenues([{ venue: '', city: 'Whistler, BC' }, { venue: null, city: null }, { venue: '  ', city: null }])).toEqual([])
  })

  it('takes the city most of its events used, first seen on a tie', () => {
    const plan = planVenues([
      { venue: 'Hall', city: 'Pemberton' },
      { venue: 'Hall', city: 'Whistler, BC' },
      { venue: 'Hall', city: 'Whistler, BC' },
      { venue: 'Barn', city: 'Squamish' },
      { venue: 'Barn', city: 'Pemberton' },
      { venue: 'Shed', city: null },
    ])
    expect(plan.map((v) => v.city)).toEqual(['Whistler, BC', 'Squamish', null])
  })

  it('gives every venue a unique slug, even when names slugify the same', () => {
    const plan = planVenues([
      { venue: 'Main St.', city: null },
      { venue: 'Main St', city: null },
      { venue: '!!!', city: null },
    ])
    expect(plan.map((v) => v.slug)).toEqual(['main-st', 'main-st-2', 'venue'])
  })
})
