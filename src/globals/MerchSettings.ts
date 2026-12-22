import type { GlobalConfig } from 'payload'

import { GROUPS } from '../lib/admin/groups'
import { whenFeatureOn } from '../lib/featureFlags'
import { adminOnly } from '../lib/ticketing/access'

export const DEFAULT_MERCH_POLICY =
  'All merch sales are final, but we can swap a size if we have yours in stock. If something is faulty or we gave you the wrong item, get in touch and we will put it right.'
export const DEFAULT_PICKUP_NOTE = 'Show your order number at the merch table.'

export const MerchSettings: GlobalConfig = {
  slug: 'merch-settings',
  label: 'Merch settings',
  admin: { group: GROUPS.tickets, description: 'GST, hold time and the support email come from Ticketing settings.' },
  access: { read: whenFeatureOn('merchShop', adminOnly), update: whenFeatureOn('merchShop', adminOnly) },
  fields: [
    {
      name: 'pickupNote',
      type: 'text',
      defaultValue: DEFAULT_PICKUP_NOTE,
      admin: { description: 'Where to collect at the event. Shown on the order page and in the email.' },
    },
    {
      name: 'policy',
      type: 'textarea',
      label: 'Returns policy',
      defaultValue: DEFAULT_MERCH_POLICY,
      admin: { description: 'Shown at checkout (fans must tick to accept) and in the email.' },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'shippingEnabled',
          type: 'checkbox',
          defaultValue: true,
          label: 'Offer delivery in Whistler',
          admin: { width: '50%', description: 'Off: pickup at an event only.' },
        },
        {
          name: 'shippingPrice',
          label: 'Delivery price',
          type: 'number',
          min: 0,
          defaultValue: 0,
          admin: {
            width: '50%',
            step: 0.01,
            description: 'CAD, one flat price per order. 0 is free.',
            condition: (data) => Boolean(data?.shippingEnabled),
          },
        },
      ],
    },
  ],
}
