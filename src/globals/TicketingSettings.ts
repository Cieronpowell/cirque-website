import type { GlobalConfig } from 'payload'
import { GROUPS } from '../lib/admin/groups'

import { adminOnly } from '../lib/ticketing/access'

export const DEFAULT_REFUND_POLICY =
  'All sales are final. Tickets are non-refundable unless the event is cancelled.'

export const TicketingSettings: GlobalConfig = {
  slug: 'ticketing-settings',
  label: 'Ticketing settings',
  admin: { group: GROUPS.tickets },
  access: { read: adminOnly, update: adminOnly },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'bookingFee',
          type: 'number',
          min: 0,
          defaultValue: 0,
          admin: { width: '50%', step: 0.01, description: 'CAD added per ticket. 0 = the Cirque covers card fees.' },
        },
        {
          name: 'maxTicketsPerOrder',
          type: 'number',
          min: 1,
          max: 50,
          defaultValue: 10,
          admin: { width: '50%' },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'holdMinutes',
          type: 'number',
          min: 5,
          max: 60,
          defaultValue: 10,
          admin: { width: '50%', description: 'How long tickets are held while a fan pays' },
        },
        { name: 'supportEmail', type: 'email', admin: { width: '50%', description: 'Shown in ticket emails for questions' } },
      ],
    },
    {
      name: 'gst',
      type: 'group',
      label: 'GST',
      fields: [
        { name: 'enabled', type: 'checkbox', defaultValue: false, label: 'Charge GST on tickets and merch' },
        {
          type: 'row',
          fields: [
            { name: 'rate', type: 'number', defaultValue: 5, min: 0, max: 20, admin: { width: '50%', description: '%' } },
            { name: 'number', type: 'text', label: 'GST number', admin: { width: '50%', description: 'Printed on receipts' } },
          ],
        },
      ],
    },
    {
      name: 'passOn',
      type: 'group',
      label: 'Waitlist and ticket pass-on',
      admin: { description: 'Used while the Waitlist and ticket pass-on feature is on.' },
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'cardFee',
              label: 'Who covers the card fee',
              type: 'select',
              required: true,
              defaultValue: 'owner',
              options: [
                { label: 'The person passing it on', value: 'owner' },
                { label: 'The Cirque', value: 'cirque' },
              ],
              admin: {
                width: '50%',
                description: "Square keeps its fee when money goes back to a card. Changing this doesn't change tickets already put up.",
              },
            },
            {
              name: 'offerHours',
              label: 'Hours to buy an offered ticket',
              type: 'number',
              min: 1,
              max: 72,
              defaultValue: 12,
              admin: { width: '50%', step: 1, description: 'Then it goes to the next person. Shorter close to the night.' },
            },
          ],
        },
      ],
    },
    {
      name: 'refundPolicy',
      type: 'textarea',
      defaultValue: DEFAULT_REFUND_POLICY,
      admin: { description: 'Shown at checkout (fans must tick to accept) and in ticket emails.' },
    },
  ],
}
