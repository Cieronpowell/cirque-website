import { describe, expect, it } from 'vitest'

import { slugField, slugify } from '@/lib/slugField'

describe('slugify', () => {
  it.each([
    ['Cirque Club Night', 'cirque-club-night'],
    ['  Takeover @ The GLC!! ', 'takeover-the-glc'],
    ['Festival 2027', 'festival-2027'],
  ])('%s -> %s', (input, out) => {
    expect(slugify(input)).toBe(out)
  })
})

describe('slugField hook', () => {
  const field = slugField('title') as { hooks: { beforeValidate: Array<(a: object) => unknown> } }
  const run = (value: unknown, data: object) => field.hooks.beforeValidate[0]({ value, data })

  it('builds the slug from the title when blank', () => {
    expect(run('', { title: 'Cirque Festival' })).toBe('cirque-festival')
  })
  it('keeps and cleans a slug typed by an editor', () => {
    expect(run('My Custom Slug', { title: 'Other' })).toBe('my-custom-slug')
  })
})
