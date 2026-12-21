import type { CollectionConfig } from 'payload'
import { GROUPS } from '../lib/admin/groups'

import { adminOnly } from '../lib/ticketing/access'

import { ensureEventGallery } from '../lib/galleries'
import { slugField } from '../lib/slugField'
import { validateEndDate, validateUrl } from '../lib/validators'

export const EVENT_CATEGORIES = [
  { label: 'Underground Events', value: 'club-nights' },
  { label: 'Summer Series', value: 'festival' },
  { label: 'Guest DJs', value: 'promotions' },
  { label: 'Pop Ups', value: 'events' },
] as const

export const Events: CollectionConfig = {
  slug: 'events',
  admin: {
    group: GROUPS.events,
    useAsTitle: 'title',
    defaultColumns: ['title', 'date', 'venue', 'category', '_status'],
    description: 'Shows, club nights, festival dates and pop-ups. Published events appear on the site.',
  },
  access: {
    read: ({ req }) => (req.user ? true : { _status: { equals: 'published' } }),
    // Door staff logins can read but not change content.
    create: adminOnly,
    update: adminOnly,
    delete: adminOnly,
  },
  versions: { drafts: true },
  hooks: {
    // An event gets its gallery once it has ended: here when a past event is published or edited,
    // otherwise from the hourly job (createGalleriesForEndedEvents).
    afterChange: [
      async ({ doc, req }) => {
        // A gallery problem must never stop an event being published; it can be added by hand.
        try {
          await ensureEventGallery(req.payload, doc, req)
        } catch (err) {
          req.payload.logger.error({ err, event: doc.id }, 'Could not create the event gallery')
        }
        return doc
      },
    ],
  },
  defaultSort: 'date',
  fields: [
    { name: 'title', type: 'text', required: true },
    slugField('title', 'event'),
    {
      type: 'row',
      fields: [
        {
          name: 'date',
          type: 'date',
          required: true,
          admin: { date: { pickerAppearance: 'dayAndTime' }, width: '50%' },
        },
        {
          name: 'endDate',
          type: 'date',
          admin: { date: { pickerAppearance: 'dayAndTime' }, width: '50%' },
          validate: (value: unknown, { siblingData }: { siblingData: Record<string, unknown> }) =>
            validateEndDate(value, siblingData?.date),
        },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'venue', type: 'text', admin: { width: '50%' } },
        { name: 'city', type: 'text', defaultValue: 'Whistler, BC', admin: { width: '50%' } },
      ],
    },
    {
      name: 'category',
      type: 'select',
      required: true,
      defaultValue: 'club-nights',
      options: [...EVENT_CATEGORIES],
    },
    { name: 'image', type: 'upload', relationTo: 'media' },
    { name: 'summary', type: 'textarea', maxLength: 240 },
    { name: 'description', type: 'richText' },
    {
      name: 'djs',
      type: 'relationship',
      relationTo: 'djs',
      hasMany: true,
      label: 'Lineup (DJ profiles)',
      admin: { description: 'Pick DJs from the DJs list, in set order. Each links to their profile.' },
    },
    {
      name: 'lineup',
      type: 'array',
      label: 'Other artists',
      labels: { singular: 'Artist', plural: 'Other artists' },
      admin: { description: "Names without a DJ profile. They're listed after the DJs above." },
      fields: [{ name: 'name', type: 'text', required: true }],
    },
    { name: 'ticketUrl', type: 'text', label: 'Ticket link', validate: validateUrl },
    {
      name: 'featured',
      type: 'checkbox',
      defaultValue: false,
      admin: { position: 'sidebar', description: 'Pin to the homepage Upcoming row.' },
    },
  ],
}
