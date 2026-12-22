import type { CollectionConfig, FieldAccess } from 'payload'
import { GROUPS } from '../lib/admin/groups'

import { isFeatureOn } from '../lib/featureFlags'
import { MERCH_SIZES } from '../lib/merch/sizes'
import { adminOnly, isAdminUser } from '../lib/ticketing/access'
import { validateStock, validateUrl } from '../lib/validators'

/** Stock is for the team, and only while the shop is switched on. The shop works out what's left on the server. */
const stockAccess: FieldAccess = async ({ req }) => isAdminUser(req.user) && (await isFeatureOn(req.payload, 'merchShop'))

export const Merch: CollectionConfig = {
  slug: 'merch',
  labels: { singular: 'Merch item', plural: 'Merch' },
  admin: {
    group: GROUPS.website,
    useAsTitle: 'name',
    defaultColumns: ['name', 'price', 'available'],
    description:
      'Products shown on the Merch page.',
  },
  access: { read: () => true, create: adminOnly, update: adminOnly, delete: adminOnly },
  fields: [
    { name: 'name', type: 'text', required: true },
    {
      type: 'row',
      fields: [
        { name: 'price', type: 'number', min: 0, admin: { width: '50%', step: 0.01, description: 'CAD', components: { Cell: '/components/admin/PlainCells#MoneyCell' } } },
        {
          name: 'available',
          type: 'checkbox',
          defaultValue: true,
          admin: {
            width: '50%',
            description: 'Untick to stop selling it and stamp it Sold out.',
            components: { Cell: '/components/admin/PlainCells#YesNoCell' },
          },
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
      access: { read: stockAccess, create: stockAccess, update: stockAccess },
      admin: {
        description:
          'Add a price and stock to sell this on the site. One line per size. Enter the total for sale online, including any already sold online: the site takes sales off by itself. Got 10 more? Add 10. Sold some at a show? Take them off.',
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
      label: 'Sizes and buy link',
      admin: {
        description: "For items that aren't sold on this site: the sizes to list and where to buy it.",
      },
      fields: [
        { name: 'sizes', type: 'select', hasMany: true, options: [...MERCH_SIZES] },
        { name: 'buyUrl', type: 'text', label: 'Buy link', validate: validateUrl },
      ],
    },
  ],
}
