import type { CollectionConfig } from 'payload'
import { GROUPS } from '../../lib/admin/groups'

import { adminOnly } from '../../lib/ticketing/access'

export const TICKET_STATUSES = [
  { label: 'Held at checkout', value: 'held' },
  { label: 'Valid', value: 'valid' },
  { label: 'Checked in', value: 'checked-in' },
  { label: 'Void', value: 'void' },
] as const

export const Tickets: CollectionConfig = {
  slug: 'tickets',
  admin: {
    group: GROUPS.tickets,
    useAsTitle: 'code',
    defaultColumns: ['code', 'holderName', 'event', 'tier', 'status', 'checkedInAt'],
    listSearchableFields: ['code', 'holderName'],
    description: 'One row per ticket (and QR code). Use Door scanner to check people in.',
  },
  access: { read: adminOnly, create: () => false, update: adminOnly, delete: () => false },
  timestamps: true,
  fields: [
    { name: 'code', type: 'text', required: true, unique: true, admin: { readOnly: true } },
    {
      type: 'row',
      fields: [
        { name: 'event', type: 'relationship', relationTo: 'events', required: true, index: true, admin: { readOnly: true, width: '33%' } },
        { name: 'tier', type: 'relationship', relationTo: 'ticket-tiers', required: true, index: true, admin: { readOnly: true, width: '33%' } },
        { name: 'order', type: 'relationship', relationTo: 'orders', required: true, index: true, admin: { readOnly: true, width: '33%' } },
      ],
    },
    { name: 'holderName', type: 'text' },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'held',
      index: true,
      options: [...TICKET_STATUSES],
      admin: { position: 'sidebar', description: 'Set to Void to stop a ticket working at the door.' },
    },
    { name: 'expiresAt', type: 'date', index: true, admin: { readOnly: true, position: 'sidebar', date: { pickerAppearance: 'dayAndTime' } } },
    { name: 'checkedInAt', type: 'date', admin: { readOnly: true, position: 'sidebar', date: { pickerAppearance: 'dayAndTime' } } },
    { name: 'checkedInBy', type: 'relationship', relationTo: 'users', admin: { readOnly: true, position: 'sidebar' } },
  ],
}
