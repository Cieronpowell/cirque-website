import type { CollectionConfig } from 'payload'
import { GROUPS } from '../../lib/admin/groups'

import { adminOnly } from '../../lib/ticketing/access'

export const ORDER_STATUSES = [
  { label: 'Waiting for payment', value: 'pending' },
  { label: 'Paid', value: 'paid' },
  { label: 'Expired (not paid)', value: 'expired' },
  { label: 'Refunded', value: 'refunded' },
  { label: 'Complimentary', value: 'comp' },
] as const

const money = (name: string, label?: string) =>
  ({
    name,
    label,
    type: 'number',
    defaultValue: 0,
    admin: { readOnly: true, width: '20%', step: 0.01, components: { Cell: '/components/admin/PlainCells#MoneyCell' } },
  }) as const

export const Orders: CollectionConfig = {
  slug: 'orders',
  admin: {
    group: GROUPS.tickets,
    useAsTitle: 'orderNumber',
    defaultColumns: ['orderNumber', 'event', 'buyerName', 'buyerEmail', 'total', 'status', 'createdAt'],
    listSearchableFields: ['orderNumber', 'buyerEmail', 'buyerName'],
    description: 'Every ticket order. Orders are created by the site checkout; amounts are in CAD.',
  },
  access: {
    read: adminOnly,
    // Orders only come from the checkout (server side). Staff can edit names and notes.
    create: () => false,
    update: adminOnly,
    delete: () => false,
  },
  timestamps: true,
  fields: [
    {
      name: 'actions',
      type: 'ui',
      admin: { components: { Field: '/components/admin/OrderActions#OrderActions' } },
    },
    {
      type: 'row',
      fields: [
        { name: 'orderNumber', type: 'text', required: true, unique: true, admin: { readOnly: true, width: '33%' } },
        {
          name: 'status',
          type: 'select',
          required: true,
          defaultValue: 'pending',
          index: true,
          options: [...ORDER_STATUSES],
          admin: { readOnly: true, width: '33%' },
        },
        { name: 'event', type: 'relationship', relationTo: 'events', required: true, index: true, admin: { readOnly: true, width: '33%' } },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'buyerName', type: 'text', required: true, admin: { width: '50%' } },
        { name: 'buyerEmail', type: 'email', required: true, index: true, admin: { width: '50%' } },
      ],
    },
    {
      name: 'items',
      type: 'array',
      admin: { readOnly: true },
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'tier', type: 'relationship', relationTo: 'ticket-tiers', admin: { width: '40%' } },
            { name: 'name', type: 'text', admin: { width: '30%' } },
            { name: 'quantity', type: 'number', admin: { width: '15%' } },
            { name: 'unitPrice', type: 'number', admin: { width: '15%', step: 0.01 } },
          ],
        },
      ],
    },
    {
      type: 'row',
      fields: [
        money('subtotal'),
        money('discount'),
        money('bookingFee', 'Booking fee'),
        money('gst', 'GST'),
        money('total'),
      ],
    },
    {
      type: 'row',
      fields: [
        { ...money('processingFee', 'Square fee'), admin: { readOnly: true, width: '33%', step: 0.01, components: { Cell: '/components/admin/PlainCells#MoneyCell' } } },
        { ...money('refundedAmount', 'Refunded'), admin: { readOnly: true, width: '33%', step: 0.01, components: { Cell: '/components/admin/PlainCells#MoneyCell' } } },
        { name: 'promoCode', type: 'relationship', relationTo: 'promo-codes', admin: { readOnly: true, width: '33%' } },
      ],
    },
    {
      name: 'acceptedPolicy',
      type: 'checkbox',
      label: 'Buyer accepted the refund policy',
      admin: { readOnly: true, components: { Cell: '/components/admin/PlainCells#YesNoCell' } },
    },
    {
      // Both set at checkout, or from the fan's tickets page (src/lib/crews).
      type: 'row',
      fields: [
        { name: 'crew', type: 'relationship', relationTo: 'crews', index: true, admin: { readOnly: true, width: '50%', condition: (data) => Boolean(data?.crew) } },
        {
          name: 'crewName',
          type: 'text',
          label: 'Name shown to the crew',
          admin: { width: '50%', condition: (data) => Boolean(data?.crew) },
        },
      ],
    },
    { name: 'notes', type: 'textarea' },
    {
      name: 'square',
      type: 'group',
      admin: { readOnly: true },
      fields: [
        { name: 'paymentLinkId', type: 'text' },
        { name: 'paymentLinkUrl', type: 'text' },
        { name: 'orderId', type: 'text', index: true },
        { name: 'paymentId', type: 'text', index: true },
        { name: 'receiptUrl', type: 'text' },
      ],
    },
    {
      name: 'refund',
      type: 'group',
      admin: { readOnly: true, condition: (data) => Boolean(data?.refund?.refundId || data?.refund?.status) },
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'refundId', type: 'text', label: 'Square refund id', admin: { width: '50%' } },
            { name: 'status', type: 'text', label: 'Square refund status', admin: { width: '50%' } },
          ],
        },
        { name: 'seenIds', type: 'text', admin: { hidden: true } },
      ],
    },
    {
      // Hash of the buyer's IP, to stop one address holding lots of tickets at once.
      name: 'ipHash',
      type: 'text',
      index: true,
      admin: { hidden: true },
      access: { read: () => false, update: () => false },
    },
    {
      name: 'accessToken',
      type: 'text',
      required: true,
      unique: true,
      admin: { hidden: true },
      access: { read: () => false, update: () => false },
    },
    // The offer (ticket-offers id) this order buys, when it's for a passed-on ticket. A plain number: offers
    // already link to orders, and tables linked both ways can't be restored from a backup.
    { name: 'passOnOffer', type: 'number', index: true, admin: { hidden: true } },
    { name: 'expiresAt', type: 'date', admin: { readOnly: true, position: 'sidebar', date: { pickerAppearance: 'dayAndTime' } } },
    { name: 'paidAt', type: 'date', index: true, admin: { readOnly: true, position: 'sidebar', date: { pickerAppearance: 'dayAndTime' } } },
    { name: 'refundedAt', type: 'date', index: true, admin: { readOnly: true, position: 'sidebar', date: { pickerAppearance: 'dayAndTime' } } },
    {
      // Set by the hourly night camera job (src/lib/camera/job.ts), so each buyer hears once.
      name: 'photosEmailAt',
      type: 'date',
      label: 'Photos email sent',
      admin: { readOnly: true, position: 'sidebar', date: { pickerAppearance: 'dayAndTime' }, condition: (data) => Boolean(data?.photosEmailAt) },
    },
    { name: 'emailSentAt', type: 'date', admin: { readOnly: true, position: 'sidebar', date: { pickerAppearance: 'dayAndTime' } } },
    {
      name: 'dayBeforeSentAt',
      type: 'date',
      label: 'Day-before email',
      admin: {
        readOnly: true,
        position: 'sidebar',
        date: { pickerAppearance: 'dayAndTime' },
        condition: (data) => Boolean(data?.dayBeforeSentAt),
      },
    },
  ],
}
