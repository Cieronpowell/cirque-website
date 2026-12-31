import type { CollectionConfig } from 'payload'
import { GROUPS } from '../../lib/admin/groups'

import { adminOnly } from '../../lib/ticketing/access'
import { normalizePromoCode } from '../../lib/ticketing/promo'

export const PromoCodes: CollectionConfig = {
  slug: 'promo-codes',
  labels: { singular: 'Promo code', plural: 'Promo codes' },
  admin: {
    group: GROUPS.tickets,
    useAsTitle: 'code',
    defaultColumns: ['code', 'discountType', 'amount', 'maxUses', 'validUntil', 'active'],
    description: 'Discount codes fans type at checkout. Leave events and tiers blank to allow every one.',
  },
  access: { read: adminOnly, create: adminOnly, update: adminOnly, delete: adminOnly },
  fields: [
    {
      name: 'code',
      type: 'text',
      required: true,
      unique: true,
      admin: { description: 'Letters, numbers, - and _. Not case sensitive.' },
      hooks: { beforeValidate: [({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value)] },
      validate: (value: unknown) =>
        normalizePromoCode(value) ? true : 'Use 2-40 letters, numbers, - or _ with no spaces.',
    },
    {
      type: 'row',
      fields: [
        {
          name: 'discountType',
          type: 'select',
          required: true,
          defaultValue: 'percent',
          options: [
            { label: '% off tickets', value: 'percent' },
            { label: '$ off the order', value: 'fixed' },
          ],
          admin: { width: '50%' },
        },
        {
          name: 'amount',
          type: 'number',
          required: true,
          min: 0,
          admin: { width: '50%', step: 0.01, description: 'Percent (e.g. 10) or dollars (e.g. 5)', components: { Cell: '/components/admin/PlainCells#PromoAmountCell' } },
          validate: (value: unknown, { siblingData }: { siblingData: Record<string, unknown> }) => {
            if (typeof value !== 'number' || value < 0) return 'Enter a positive number.'
            if (siblingData?.discountType === 'percent' && value > 100) return 'A percent can be at most 100.'
            return true
          },
        },
      ],
    },
    {
      name: 'maxUses',
      type: 'number',
      min: 0,
      admin: { description: 'How many orders can use it. Blank or 0 = unlimited.', components: { Cell: '/components/admin/PlainCells#PromoUsesCell' } },
    },
    {
      name: 'maxTickets',
      label: 'Tickets it covers',
      type: 'number',
      min: 0,
      admin: {
        step: 1,
        description: 'How many tickets in an order get the % off, dearest first. Blank or 0 = all of them.',
        condition: (_, siblingData) => siblingData?.discountType === 'percent',
      },
    },
    {
      type: 'row',
      fields: [
        { name: 'validFrom', type: 'date', admin: { width: '50%', date: { pickerAppearance: 'dayAndTime' } } },
        { name: 'validUntil', type: 'date', admin: { width: '50%', date: { pickerAppearance: 'dayAndTime' } } },
      ],
    },
    { name: 'events', type: 'relationship', relationTo: 'events', hasMany: true },
    { name: 'tiers', type: 'relationship', relationTo: 'ticket-tiers', hasMany: true },
    { name: 'notes', type: 'textarea', admin: { description: 'Who it is for, e.g. "DJ guest list"' } },
    { name: 'active', type: 'checkbox', defaultValue: true, admin: { position: 'sidebar', components: { Cell: '/components/admin/PlainCells#YesNoCell' } } },
  ],
}
