import { describe, expect, it } from 'vitest'

import { djLinks, populated, sortDJs } from '@/lib/djs'

describe('djLinks', () => {
  it('returns filled-in links in display order and trims them', () => {
    expect(
      djLinks({ website: 'https://dj.example', instagram: ' https://instagram.com/dj ', soundcloud: '', spotify: null }),
    ).toEqual([
      { key: 'instagram', label: 'Instagram', url: 'https://instagram.com/dj' },
      { key: 'website', label: 'Website', url: 'https://dj.example' },
    ])
  })
  it('handles a DJ with no links', () => {
    expect(djLinks(undefined)).toEqual([])
    expect(djLinks({ mixcloud: '   ' })).toEqual([])
  })
})

describe('sortDJs', () => {
  it('lists residents first, then A to Z ignoring case and a leading "DJ"', () => {
    const sorted = sortDJs([
      { name: 'zed' },
      { name: 'DJ Banjo' },
      { name: 'Marquee', resident: true },
      { name: 'acrobat' },
      { name: 'DJ Clown', resident: true },
    ])
    expect(sorted.map((d) => d.name)).toEqual(['DJ Clown', 'Marquee', 'acrobat', 'DJ Banjo', 'zed'])
  })
  it('does not change the list it was given', () => {
    const list = [{ name: 'B' }, { name: 'A' }]
    sortDJs(list)
    expect(list[0].name).toBe('B')
  })
})

describe('populated', () => {
  it('keeps documents and drops bare ids and nulls', () => {
    expect(populated([1, { id: 2 }, null, { id: 3 }])).toEqual([{ id: 2 }, { id: 3 }])
    expect(populated(null)).toEqual([])
  })
})
