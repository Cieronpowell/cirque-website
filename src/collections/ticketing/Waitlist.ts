import type { CollectionConfig } from 'payload'
import { GROUPS } from '../../lib/admin/groups'

import { whenFeatureOn } from '../../lib/featureFlags'
import { adminOnly } from '../../lib/ticketing/access'

const listAdmins = whenFeatureOn('waitlist', adminOnly)

export const WAITLIST_STATUSES = [
  // They still have to press the button behind the link we emailed. Never offered a ticket.
  { label: 'Email not confirmed', value: 'unconfirmed' },
  { label: 'Waiting', value: 'waiting' },
  { label: 'Offered a ticket', value: 'offered' },
  { label: 'Bought a ticket', value: 'bought' },
  { label: 'Ran out of time', value: 'missed' },
  { label: 'Left the list', value: 'left' },
] as const

/** People who want a ticket for a sold-out night. One entry is one person and one ticket. */
export const Waitlist: CollectionConfig = {
  slug: 'waitlist',
  labels: { singular: 'Waitlist entry', plural: 'Waitlist' },
  admin: {
    group: GROUPS.tickets,
    useAsTitle: 'email',
    defaultColumns: ['name', 'email', 'event', 'status', 'queuedAt'],
    listSearchableFields: ['name', 'email'],
    description:
      'People waiting for a ticket to a sold-out night, first come first served once their email is confirmed. The site emails the next person when someone passes on a ticket. Entries are deleted 30 days after the night.',
  },
  // Names and emails are private. Fans only see their own place, through the link in their email.
  access: { read: listAdmins, create: () => false, update: () => false, delete: listAdmins },
  defaultSort: 'queuedAt',
  timestamps: true,
  fields: [
    { name: 'event', type: 'relationship', relationTo: 'events', required: true, index: true },
    { name: 'name', type: 'text', required: true },
    { name: 'email', type: 'email', required: true },
    // The same inbox under another spelling is the same person (src/lib/ticketing/buyer.ts).
    { name: 'emailKey', type: 'text', required: true, index: true, admin: { hidden: true } },
    { name: 'status', type: 'select', required: true, defaultValue: 'unconfirmed', index: true, options: [...WAITLIST_STATUSES] },
    {
      name: 'queuedAt',
      label: 'In the queue since',
      type: 'date',
      required: true,
      index: true,
      admin: { date: { pickerAppearance: 'dayAndTime' } },
    },
    {
      name: 'token',
      type: 'text',
      required: true,
      unique: true,
      admin: { hidden: true },
      access: { read: () => false },
    },
  ],
}
