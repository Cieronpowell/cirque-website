import { describe, expect, it } from 'vitest'

import { slugField, slugify, uniqueSlug } from '@/lib/slugField'

describe('slugify', () => {
  it.each([
    ['Cirque Club Night', 'cirque-club-night'],
    ['  Takeover @ The GLC!! ', 'takeover-the-glc'],
    ['Festival 2027', 'festival-2027'],
    ['✶✶✶', ''],
  ])('%s -> %s', (input, out) => {
    expect(slugify(input)).toBe(out)
  })
})

describe('uniqueSlug', () => {
  it('returns the base when it is free', async () => {
    expect(await uniqueSlug('club-night', async () => false)).toBe('club-night')
  })
  it('adds a counter until it finds a free slug', async () => {
    const taken = new Set(['club-night', 'club-night-2'])
    expect(await uniqueSlug('club-night', async (s) => taken.has(s))).toBe('club-night-3')
  })
})

describe('slugField hook (no database)', () => {
  const field = slugField('title', 'event') as {
    hooks: { beforeValidate: Array<(a: object) => Promise<unknown>> }
  }
  const run = (value: unknown, data: object) => field.hooks.beforeValidate[0]({ value, data })

  it('builds the slug from the title when blank', async () => {
    expect(await run('', { title: 'Cirque Festival' })).toBe('cirque-festival')
  })
  it('keeps and cleans a slug typed by an editor', async () => {
    expect(await run('My Custom Slug', { title: 'Other' })).toBe('my-custom-slug')
  })
  it('falls back when the title has no letters or digits', async () => {
    expect(await run('', { title: '✶✶✶' })).toBe('event')
  })
})
