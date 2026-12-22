import type { CollectionConfig, Field } from 'payload'

import { GROUPS } from '../../lib/admin/groups'
import { whenFeatureOn } from '../../lib/featureFlags'
import { MERCH_SIZES } from '../../lib/merch/sizes'
import { adminOnly } from '../../lib/ticketing/access'

const money = (name: string, label: string): Field => ({
  name,
  label,
  type: 'number',
  defaultValue: 0,
  admin: { readOnly: true, width: '20%', step: 0.01 },
})

const when = (name: string): Field => ({
  name,
  type: 'date',
  index: name === 'paidAt' || name === 'refundedAt',
  admin: { readOnly: true, position: 'sidebar', date: { pickerAppearance: 'dayAndTime' } },
})

export const MerchOrders: CollectionConfig = {
  slug: 'merch-orders',
  labels: { singular: 'Merch order', plural: 'Merch orders' },
  admin: {
    group: GROUPS.tickets,
    useAsTitle: 'orderNumber',
    defaultColumns: ['orderNumber', 'buyerName', 'summary', 'pickupEvent', 'handover', 'status', 'total'],
    listSearchableFields: ['orderNumber', 'buyerName', 'buyerEmail'],
    description:
      'Merch bought on the site. For a pickup list, filter by Pickup event and Handover. Only hand over orders whose status is Paid.',
  },
  access: {
    read: whenFeatureOn('merchShop', adminOnly),
    // Orders only come from the checkout. Staff can change the pickup event, handover and notes.
    create: () => false,
    update: whenFeatureOn('merchShop', adminOnly),
    delete: () => false,
  },
  timestamps: true,
  fields: [
    { name: 'actions', type: 'ui', admin: { components: { Field: '/components/admin/MerchOrderActions#MerchOrderActions' } } },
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
          options: [
            { label: 'Waiting for payment', value: 'pending' },
            { label: 'Paid', value: 'paid' },
            { label: 'Expired (not paid)', value: 'expired' },
            { label: 'Refunded', value: 'refunded' },
          ],
          admin: { readOnly: true, width: '33%' },
        },
        {
          name: 'handover',
          type: 'select',
          required: true,
          defaultValue: 'waiting',
          index: true,
          options: [
            { label: 'To hand over', value: 'waiting' },
            { label: 'Picked up or shipped', value: 'done' },
          ],
          admin: { width: '33%' },
        },
      ],
    },
    { name: 'summary', type: 'text', label: 'Items', admin: { readOnly: true } },
    {
      type: 'row',
      fields: [
        { name: 'buyerName', type: 'text', required: true, admin: { width: '50%' } },
        { name: 'buyerEmail', type: 'email', required: true, index: true, admin: { width: '50%' } },
      ],
    },
    {
      name: 'delivery',
      type: 'select',
      required: true,
      defaultValue: 'pickup',
      options: [
        { label: 'Pickup at an event', value: 'pickup' },
        { label: 'Shipping', value: 'ship' },
      ],
      admin: { readOnly: true },
    },
    {
      name: 'pickupEvent',
      type: 'relationship',
      relationTo: 'events',
      index: true,
      admin: { condition: (data) => data?.delivery !== 'ship' },
    },
    {
      name: 'address',
      type: 'group',
      admin: { condition: (data) => data?.delivery === 'ship' },
      fields: [
        { name: 'line1', type: 'text', label: 'Street address' },
        { name: 'line2', type: 'text', label: 'Unit' },
        {
          type: 'row',
          fields: [
            { name: 'city', type: 'text', admin: { width: '34%' } },
            { name: 'province', type: 'text', admin: { width: '33%' } },
            { name: 'postalCode', type: 'text', admin: { width: '33%' } },
          ],
        },
      ],
    },
    {
      name: 'items',
      type: 'array',
      label: 'What was bought',
      admin: { readOnly: true, initCollapsed: true },
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'product', type: 'relationship', relationTo: 'merch', admin: { width: '30%' } },
            { name: 'name', type: 'text', admin: { width: '25%' } },
            { name: 'size', type: 'select', options: [...MERCH_SIZES], admin: { width: '15%' } },
            { name: 'quantity', type: 'number', admin: { width: '15%' } },
            { name: 'unitPrice', type: 'number', admin: { width: '15%', step: 0.01 } },
          ],
        },
      ],
    },
    {
      type: 'row',
      fields: [money('subtotal', 'Items total'), money('shipping', 'Shipping'), money('gst', 'GST'), money('total', 'Total')],
    },
    { type: 'row', fields: [money('processingFee', 'Square fee'), money('refundedAmount', 'Refunded')] },
    { name: 'notes', type: 'textarea' },
    {
      name: 'square',
      type: 'group',
      admin: { readOnly: true },
      fields: [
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
        { name: 'refundId', type: 'text', label: 'Square refund id' },
        { name: 'status', type: 'text', label: 'Square refund status' },
        { name: 'seenIds', type: 'text', admin: { hidden: true } },
      ],
    },
    {
      // Hash of the buyer's IP, to stop one address holding lots of stock at once.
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
    when('expiresAt'),
    when('paidAt'),
    when('refundedAt'),
    when('emailSentAt'),
  ],
}
