import type { CollectionConfig } from 'payload'

import { adminOnly, isAdminUser } from '../../lib/ticketing/access'
import { validateTicketLimit } from '../../lib/validators'

export const TicketTiers: CollectionConfig = {
  slug: 'ticket-tiers',
  labels: { singular: 'Ticket tier', plural: 'Ticket tiers' },
  admin: {
    // Not in the menu: tiers are managed on each event's Tickets tab. Don't use `hidden` here, it
    // would also switch off the pages and drawers that tab opens to add and edit tiers.
    group: false,
    useAsTitle: 'name',
    defaultColumns: ['name', 'event', 'price', 'capacity', 'salesStart', 'active'],
    description:
      'Prices and quantities for each event (Early bird, Tier 1, Door...). An event sells tickets on the site once it has an active tier.',
  },
  access: {
    // Active tiers of published events are public (prices are on the site). Hidden tiers, and the
    // tiers of an event that hasn't been announced, are only for admins.
    read: ({ req }) =>
      isAdminUser(req.user) || { active: { equals: true }, 'event._status': { equals: 'published' } },
    create: adminOnly,
    update: adminOnly,
    delete: adminOnly,
  },
  defaultSort: 'sortOrder',
  fields: [
    { name: 'event', type: 'relationship', relationTo: 'events', required: true, index: true },
    { name: 'name', type: 'text', required: true, admin: { description: 'e.g. Early bird, Tier 1' } },
    {
      type: 'row',
      fields: [
        {
          name: 'price',
          type: 'number',
          required: true,
          min: 0,
          admin: {
            width: '33%',
            step: 0.01,
            description: 'CAD, per ticket',
            components: { Cell: '/components/admin/TierCells#TierPriceCell' },
          },
        },
        {
          name: 'capacity',
          type: 'number',
          required: true,
          min: 0,
          admin: { width: '33%', description: 'How many tickets this tier can sell' },
        },
        {
          name: 'sortOrder',
          type: 'number',
          defaultValue: 0,
          admin: { width: '33%', description: 'Lower sells first. The next opens when this sells out or has a limit per person.' },
        },
      ],
    },
    {
      name: 'maxPerBuyer',
      label: 'Limit per person',
      type: 'number',
      min: 1,
      validate: validateTicketLimit,
      admin: {
        step: 1,
        components: { Cell: '/components/admin/TierCells#TierLimitCell' },
        description:
          'The most one person (email address) can buy of this tier, across all their orders. e.g. 1 for Early bird. The next tier opens alongside it, so they can add tickets for friends. Blank = no limit.',
      },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'salesStart',
          type: 'date',
          admin: { width: '50%', date: { pickerAppearance: 'dayAndTime' }, description: 'Blank = on sale now' },
        },
        {
          name: 'salesEnd',
          type: 'date',
          admin: { width: '50%', date: { pickerAppearance: 'dayAndTime' }, description: 'Blank = until the event starts' },
        },
      ],
    },
    { name: 'description', type: 'text', admin: { description: 'Optional line shown under the tier name' } },
    {
      name: 'active',
      type: 'checkbox',
      defaultValue: true,
      admin: {
        position: 'sidebar',
        description: 'Untick to hide this tier from the site.',
        components: { Cell: '/components/admin/TierCells#TierActiveCell' },
      },
    },
  ],
}
