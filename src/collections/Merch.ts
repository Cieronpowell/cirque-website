import type { CollectionConfig } from 'payload'
import { GROUPS } from '../lib/admin/groups'

import { adminOnly } from '../lib/ticketing/access'

import { validateUrl } from '../lib/validators'

export const Merch: CollectionConfig = {
  slug: 'merch',
  labels: { singular: 'Merch item', plural: 'Merch' },
  admin: {
    group: GROUPS.website,
    useAsTitle: 'name',
    defaultColumns: ['name', 'price', 'available'],
    description: 'Products shown on the Merch page. Link each one to where it can be bought.',
  },
  access: { read: () => true, create: adminOnly, update: adminOnly, delete: adminOnly },
  fields: [
    { name: 'name', type: 'text', required: true },
    {
      type: 'row',
      fields: [
        { name: 'price', type: 'number', min: 0, admin: { width: '50%', description: 'CAD' } },
        { name: 'available', type: 'checkbox', defaultValue: true, admin: { width: '50%' } },
      ],
    },
    { name: 'image', type: 'upload', relationTo: 'media' },
    { name: 'description', type: 'textarea' },
    {
      name: 'sizes',
      type: 'select',
      hasMany: true,
      options: ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'One size'],
    },
    { name: 'buyUrl', type: 'text', label: 'Buy link', validate: validateUrl },
  ],
}
