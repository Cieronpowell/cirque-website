import { render } from '@testing-library/react'
import type { FlattenedField, SanitizedCollectionConfig } from 'payload'
import { describe, expect, it } from 'vitest'

import { collections } from '@/collections'
import { PhoneListLabels } from '@/components/admin/PhoneListLabels'
import { columnLabels, phoneLabelCss } from '@/lib/admin/phoneLabels'

const fields = [
  { name: 'title', type: 'text', label: 'Title' },
  { name: 'plusOnes', type: 'number' },
  { name: 'updatedAt', type: 'date', label: () => 'translated' },
  { name: '_status', type: 'select', label: () => 'translated' },
  { name: 'links', type: 'group', label: 'Links', flattenedFields: [{ name: 'instagram', type: 'text', label: 'Instagram' }] },
] as unknown as FlattenedField[]

describe('phone list labels', () => {
  it('names every column, including unlabelled, translated and grouped fields', () => {
    expect(columnLabels(fields)).toEqual([
      ['cell-title', 'Title'],
      ['cell-plusOnes', 'Plus Ones'],
      ['cell-updatedAt', 'Updated At'],
      ['cell-_status', 'Status'],
      ['cell-links', 'Links'],
      ['cell-links-instagram', 'Instagram'],
    ])
  })

  it('only labels its own collection', () => {
    expect(phoneLabelCss({ slug: 'events', flattenedFields: fields.slice(0, 1) })).toBe(
      '.collection-list--events .cell-title{--phone-label:"Title"}',
    )
  })

  it('escapes a label that would break out of the CSS or the style tag', () => {
    const css = phoneLabelCss({
      slug: 'events',
      flattenedFields: [{ name: 'a', type: 'text', label: '"</style>\\' }] as unknown as FlattenedField[],
    })
    expect(css).toBe('.collection-list--events .cell-a{--phone-label:"\\22 \\3c /style\\3e \\5c "}')
  })

  it('renders a style tag, or nothing without a collection', () => {
    const collectionConfig = { slug: 'events', flattenedFields: fields } as unknown as SanitizedCollectionConfig
    expect(render(<PhoneListLabels collectionConfig={collectionConfig} />).container.querySelector('style')).not.toBeNull()
    expect(render(<PhoneListLabels />).container.innerHTML).toBe('')
  })

  it('is on every list, so a new collection gets it too', () => {
    for (const c of collections) {
      expect(c.admin?.components?.beforeListTable, c.slug).toContain('/components/admin/PhoneListLabels#PhoneListLabels')
    }
  })
})
