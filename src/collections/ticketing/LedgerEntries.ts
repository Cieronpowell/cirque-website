import type { CollectionConfig } from 'payload'
import { GROUPS } from '../../lib/admin/groups'

import { adminOnly } from '../../lib/ticketing/access'

export const EXPENSE_CATEGORIES = [
  { label: 'Artist fees', value: 'artists' },
  { label: 'Venue', value: 'venue' },
  { label: 'Production (sound, lights, decor)', value: 'production' },
  { label: 'Marketing', value: 'marketing' },
  { label: 'Staff and security', value: 'staff' },
  { label: 'Travel and accommodation', value: 'travel' },
  { label: 'Door sales (Square reader)', value: 'door-sales' },
  { label: 'Bar or merch income', value: 'bar-merch' },
  { label: 'Sponsorship', value: 'sponsorship' },
  { label: 'Other', value: 'other' },
] as const

export const LedgerEntries: CollectionConfig = {
  slug: 'ledger-entries',
  labels: { singular: 'Income or expense', plural: 'Income and expenses' },
  admin: {
    group: GROUPS.money,
    useAsTitle: 'description',
    defaultColumns: ['date', 'type', 'category', 'description', 'amount', 'event'],
    description:
      'Everything that is not an online ticket sale: artist fees, venue, door takings and so on. Online ticket sales are counted automatically.',
  },
  access: { read: adminOnly, create: adminOnly, update: adminOnly, delete: adminOnly },
  defaultSort: '-date',
  timestamps: true,
  hooks: {
    // Receipts share the Photos & files library with the site's photos, so lock them to admins.
    // ReceiptUpload already does for new files; this covers one picked from the library or sent over the API.
    afterChange: [
      async ({ doc, req }) => {
        const receipt = typeof doc.receipt === 'object' ? doc.receipt?.id : doc.receipt
        if (receipt) await req.payload.update({ collection: 'media', id: receipt, data: { private: true }, depth: 0, req })
        return doc
      },
    ],
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'type',
          type: 'select',
          required: true,
          defaultValue: 'expense',
          options: [
            { label: 'Expense', value: 'expense' },
            { label: 'Income', value: 'income' },
          ],
          admin: { width: '33%' },
        },
        { name: 'date', type: 'date', required: true, index: true, admin: { width: '33%' } },
        { name: 'category', type: 'select', required: true, options: [...EXPENSE_CATEGORIES], admin: { width: '33%' } },
      ],
    },
    { name: 'description', type: 'text', required: true },
    {
      type: 'row',
      fields: [
        {
          name: 'amount',
          type: 'number',
          required: true,
          min: 0,
          admin: { width: '33%', step: 0.01, description: 'CAD, including any GST', components: { Cell: '/components/admin/PlainCells#MoneyCell' } },
        },
        {
          name: 'gst',
          type: 'number',
          min: 0,
          defaultValue: 0,
          label: 'GST included',
          admin: { width: '33%', step: 0.01, description: 'GST part of the amount, if any', components: { Cell: '/components/admin/PlainCells#MoneyCell' } },
        },
        { name: 'party', type: 'text', label: 'Paid to / received from', admin: { width: '33%' } },
      ],
    },
    {
      name: 'event',
      type: 'relationship',
      relationTo: 'events',
      index: true,
      admin: { description: 'Leave blank for general costs (e.g. software, insurance).' },
    },
    {
      name: 'receipt',
      type: 'upload',
      relationTo: 'media',
      admin: {
        description: 'Only admins can open receipts.',
        // Uploading is done by ReceiptUpload, which locks the file from the start.
        allowCreate: false,
        components: { beforeInput: ['/components/admin/ReceiptUpload#ReceiptUpload'] },
      },
    },
    { name: 'notes', type: 'textarea' },
  ],
}
