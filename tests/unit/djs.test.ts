import { describe, expect, it } from 'vitest'

import { djLinks, parsePage, photoContexts, populated, sortDJs } from '@/lib/djs'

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

describe('photoContexts', () => {
  const media = [
    { id: 1, url: '/a.jpg', alt: 'On the decks', width: 800, height: 600 },
    { id: 2, url: '/b.jpg', alt: '' },
    { id: 3, url: '/c.jpg', alt: 'Poster' },
    { id: 4, url: null, alt: 'Missing file' },
  ]
  const gallery = [
    { image: 1, caption: 'Peak time', event: { title: 'Cirque Takeover', slug: 'cirque-takeover' } },
    { image: { id: 2, url: '/b.jpg' }, caption: 'Crowd shot', event: 99 },
  ]
  const events = [{ title: 'Big Top NYE', slug: 'big-top-nye', image: 3 }]

  it('adds the gallery caption and event, falling back to the event that uses the photo', () => {
    const out = photoContexts(media, gallery, events)
    expect(out.map((p) => p.id)).toEqual([1, 2, 3])
    expect(out[0]).toEqual({
      id: 1,
      url: '/a.jpg',
      alt: 'On the decks',
      width: 800,
      height: 600,
      caption: 'Peak time',
      event: { title: 'Cirque Takeover', slug: 'cirque-takeover' },
    })
    // Unpopulated (e.g. draft) gallery event is not linked; the caption stands in for empty alt text.
    expect(out[1]).toMatchObject({ alt: 'Crowd shot', caption: 'Crowd shot', event: null })
    expect(out[2]).toMatchObject({ caption: null, event: { title: 'Big Top NYE', slug: 'big-top-nye' } })
  })

  it('returns nothing for no photos', () => {
    expect(photoContexts([], gallery, events)).toEqual([])
  })
})

describe('parsePage', () => {
  it('reads a positive whole page number', () => {
    expect(parsePage('3')).toBe(3)
    expect(parsePage(['2', '5'])).toBe(2)
  })
  it('falls back to page 1 for missing, zero, negative, fractional or junk values', () => {
    for (const v of [undefined, '', '0', '-1', '1.5', 'abc', '1e3x']) expect(parsePage(v)).toBe(1)
  })
  it('caps silly page numbers', () => {
    expect(parsePage('99999999')).toBe(10_000)
  })
})
