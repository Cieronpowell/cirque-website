import type { CollectionConfig } from 'payload'
import { GROUPS } from '../../lib/admin/groups'

import { whenFeatureOn } from '../../lib/featureFlags'
import { adminOnly } from '../../lib/ticketing/access'

export const OFFER_STATUSES = [
  { label: 'Waiting for a buyer', value: 'open' },
  { label: 'Offered to someone', value: 'promised' },
  { label: 'Passed on', value: 'sold' },
  { label: 'Taken back', value: 'withdrawn' },
] as const

const when = { pickerAppearance: 'dayAndTime' } as const

/**
 * Tickets their owners want to pass on. The owner's ticket keeps working until someone has paid; then the
 * same ticket row moves to the buyer's order with a new code (src/lib/passOn/transfer.ts).
 */
export const TicketOffers: CollectionConfig = {
  slug: 'ticket-offers',
  labels: { singular: 'Passed-on ticket', plural: 'Passed-on tickets' },
  admin: {
    group: GROUPS.tickets,
    useAsTitle: 'id',
    defaultColumns: ['event', 'sellerOrder', 'status', 'price', 'payback', 'paybackStatus', 'soldAt'],
    description: 'Tickets people have put up for the next person on the waitlist. The site runs these by itself.',
  },
  access: { read: whenFeatureOn('waitlist', adminOnly), create: () => false, update: () => false, delete: () => false },
  defaultSort: '-createdAt',
  timestamps: true,
  fields: [
    { name: 'event', type: 'relationship', relationTo: 'events', required: true, index: true },
    { name: 'ticket', type: 'relationship', relationTo: 'tickets', required: true, index: true },
    { name: 'sellerOrder', label: 'Passed on from', type: 'relationship', relationTo: 'orders', required: true, index: true },
    { name: 'status', type: 'select', required: true, defaultValue: 'open', index: true, options: [...OFFER_STATUSES] },
    {
      type: 'row',
      fields: [
        { name: 'price', label: 'Price', type: 'number', required: true, admin: { width: '33%', step: 0.01, description: 'What the next person pays, before any booking fee' } },
        { name: 'payback', label: 'Goes back to the first owner', type: 'number', required: true, admin: { width: '33%', step: 0.01 } },
        { name: 'paybackGst', label: 'GST in that', type: 'number', defaultValue: 0, admin: { width: '33%', step: 0.01 } },
      ],
    },
    {
      name: 'paybackStatus',
      label: 'Money back',
      type: 'select',
      index: true,
      options: [
        { label: 'Sent', value: 'sent' },
        { label: 'Failed: refund it in Square', value: 'failed' },
      ],
      admin: { description: 'Blank until the ticket has been bought by someone else.' },
    },
    { name: 'promisedTo', label: 'Offered to', type: 'relationship', relationTo: 'waitlist', index: true },
    { name: 'promisedUntil', label: 'Offered until', type: 'date', index: true, admin: { date: when } },
    { name: 'buyerOrder', label: 'Passed on to', type: 'relationship', relationTo: 'orders', index: true },
    { name: 'soldAt', label: 'Passed on at', type: 'date', admin: { date: when } },
    // Set once the ticket row has moved, which must happen before the first owner is paid.
    { name: 'movedAt', type: 'date', admin: { hidden: true } },
    // The code that stopped working, so the door can say why.
    { name: 'oldCode', type: 'text', index: true, admin: { hidden: true } },
  ],
}
