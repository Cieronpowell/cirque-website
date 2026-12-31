import type { GlobalConfig } from 'payload'
import { GROUPS } from '../lib/admin/groups'

import { DEFAULT_CARD_SIZE, MAX_CARD_SIZE, MIN_CARD_SIZE } from '../lib/stamps/card'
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
      name: 'crewReward',
      type: 'group',
      label: 'Crew reward',
      admin: { description: 'Used while the Crews feature is on. Leave the reward empty to not offer one.' },
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'size', type: 'number', label: 'Tickets needed', min: 2, max: 30, defaultValue: 6, admin: { width: '30%', step: 1 } },
            {
              name: 'text',
              type: 'text',
              label: 'What the crew gets',
              maxLength: 80,
              admin: { width: '70%', description: 'Finishes the sentence "Your crew gets…", e.g. "a free ticket to the next one".' },
            },
          ],
        },
      ],
    },
    {
      name: 'stampCard',
      type: 'group',
      label: 'Stamp card',
      admin: { description: 'Used while the Hand stamps feature is on. A full card can earn a promo code, something at the door, or both.' },
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'size',
              type: 'number',
              label: 'Stamps to fill a card',
              min: MIN_CARD_SIZE,
              max: MAX_CARD_SIZE,
              defaultValue: DEFAULT_CARD_SIZE,
              admin: { width: '30%', step: 1, description: 'One stamp per night. Changing this re-sorts the stamps people already have.' },
            },
            {
              name: 'promoPercent',
              type: 'number',
              label: 'Promo code: % off',
              min: 0,
              max: 100,
              defaultValue: 50,
              admin: { width: '35%', step: 1, description: 'Each full card gets its own code, which works once. Blank or 0 = no code. Codes already earned keep working.' },
            },
            {
              name: 'promoTickets',
              type: 'number',
              label: 'Promo code: tickets it covers',
              min: 0,
              defaultValue: 1,
              admin: { width: '35%', step: 1, description: 'The dearest in the order. Blank or 0 = every ticket in it.' },
            },
          ],
        },
        {
          type: 'row',
          fields: [
            {
              name: 'reward',
              type: 'text',
              label: 'What they get at the door',
              maxLength: 80,
              admin: { width: '100%', description: 'Leave empty for nothing. Finishes the sentence "Fill the card and you get…", e.g. "free coat check". Door staff see it when someone fills a card.' },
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
