import type { CollectionConfig } from 'payload'
import { GROUPS } from '../lib/admin/groups'

import { MERCH_SIZES } from '../lib/merch/sizes'
import { adminOnly, isAdminUser } from '../lib/ticketing/access'
import { validateStock, validateUrl } from '../lib/validators'

export const Merch: CollectionConfig = {
  slug: 'merch',
  labels: { singular: 'Merch item', plural: 'Merch' },
  admin: {
    group: GROUPS.website,
    useAsTitle: 'name',
    defaultColumns: ['name', 'price', 'available'],
    description:
      'Products on the Merch page. Add a price and stock to sell one on the site. Orders are under Tickets & sales → Merch orders.',
  },
  access: { read: () => true, create: adminOnly, update: adminOnly, delete: adminOnly },
  fields: [
    { name: 'name', type: 'text', required: true },
    {
      type: 'row',
      fields: [
        { name: 'price', type: 'number', min: 0, admin: { width: '50%', step: 0.01, description: 'CAD' } },
        {
          name: 'available',
          type: 'checkbox',
          defaultValue: true,
          admin: { width: '50%', description: 'Untick to stop selling it and stamp it Sold out.' },
        },
      ],
    },
    { name: 'image', type: 'upload', relationTo: 'media' },
    { name: 'description', type: 'textarea' },
    {
      name: 'stock',
      type: 'array',
      label: 'Stock to sell on the site',
      labels: { singular: 'Size', plural: 'Sizes' },
      validate: validateStock,
      // Stock levels are for the team; the shop works out what's left on the server.
      access: { read: ({ req }) => isAdminUser(req.user) },
      admin: {
        description:
          'One line per size. Enter the total for sale online, including any already sold online: the site takes sales off by itself. Got 10 more? Add 10. Sold some at a show? Take them off.',
      },
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'size', type: 'select', required: true, options: [...MERCH_SIZES], admin: { width: '50%' } },
            { name: 'quantity', type: 'number', required: true, min: 0, defaultValue: 0, admin: { width: '50%', step: 1, description: 'Total for sale online' } },
          ],
        },
      ],
    },
    {
      type: 'collapsible',
      label: 'Sold somewhere else instead',
      admin: {
        initCollapsed: true,
        description: 'Only used while there is no stock above.',
      },
      fields: [
        { name: 'sizes', type: 'select', hasMany: true, options: [...MERCH_SIZES] },
        { name: 'buyUrl', type: 'text', label: 'Buy link', validate: validateUrl },
      ],
    },
  ],
}
