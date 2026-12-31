import type { CollectionConfig } from 'payload'
import { GROUPS } from '../lib/admin/groups'

import { isFeatureOn } from '../lib/featureFlags'
import { adminOnly, isAdminUser, publishedOnly } from '../lib/ticketing/access'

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
    components: {
      views: {
        edit: {
          // Everything about one night on one screen; the form stays on the Edit tab.
          overview: {
            Component: '/components/admin/EventOverview#EventOverview',
            path: '/overview',
            tab: { label: 'Overview', href: '/overview', order: 50 },
          },
          // These two show only while their feature is on: it decides who can read the collection.
          runSheet: {
            Component: '/components/admin/RunSheetView#RunSheetView',
            path: '/run-sheet',
            tab: { label: 'Run sheet', href: '/run-sheet', order: 60, condition: ({ permissions }) => Boolean(permissions?.collections?.['run-sheets']?.read) },
          },
          forecast: {
            Component: '/components/admin/ForecastView#ForecastView',
            path: '/forecast',
            tab: { label: 'Forecast', href: '/forecast', order: 70, condition: ({ permissions }) => Boolean(permissions?.collections?.['money-plans']?.read) },
          },
        },
      },
    },
  },
  access: {
    // Door staff see what the public sees. The door page picks its own events.
    read: publishedOnly,
    readVersions: adminOnly,
    create: adminOnly,
    update: adminOnly,
    delete: adminOnly,
  },
  versions: { drafts: true },
  hooks: {
    // A run sheet and forecast are nothing without their event, and would stop it being deleted.
    beforeDelete: [
      async ({ id, req }) => {
        for (const collection of ['run-sheets', 'money-plans'] as const) {
          await req.payload.delete({ collection, where: { event: { equals: id } }, req })
        }
      },
    ],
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
    // Slug and Featured stay outside the tabs so they sit in the sidebar on every tab.
    slugField('title', 'event'),
    {
      name: 'featured',
      type: 'checkbox',
      defaultValue: false,
      admin: { position: 'sidebar', description: 'Pin to the homepage Upcoming row.', components: { Cell: '/components/admin/PlainCells#YesNoCell' } },
    },
    {
      type: 'tabs',
      tabs: [
        {
          label: 'Event details',
          fields: [
            { name: 'title', type: 'text', required: true },
            {
              type: 'row',
              fields: [
                {
                  name: 'date',
                  type: 'date',
                  required: true,
                  label: 'Starts',
                  admin: { date: { pickerAppearance: 'dayAndTime' }, width: '50%' },
                },
                {
                  name: 'endDate',
                  type: 'date',
                  label: 'Ends',
                  admin: { date: { pickerAppearance: 'dayAndTime' }, width: '50%' },
                  validate: (value: unknown, { siblingData }: { siblingData: Record<string, unknown> }) =>
                    validateEndDate(value, siblingData?.date),
                },
              ],
            },
            {
              type: 'row',
              fields: [
                {
                  name: 'venue',
                  type: 'relationship',
                  relationTo: 'venues',
                  admin: { width: '50%', description: 'Pick a venue, or press + to add a new one.' },
                },
                {
                  name: 'city',
                  type: 'text',
                  defaultValue: 'Whistler, BC',
                  admin: { width: '50%', description: "Shown when the venue has no city, or there's no venue." },
                },
              ],
            },
            {
              name: 'category',
              type: 'select',
              required: true,
              defaultValue: 'club-nights',
              options: [...EVENT_CATEGORIES],
            },
            { name: 'image', type: 'upload', relationTo: 'media', label: 'Poster or photo' },
            {
              name: 'summary',
              type: 'textarea',
              maxLength: 240,
              admin: { description: 'One or two lines shown on event cards.' },
            },
            { name: 'description', type: 'richText' },
          ],
        },
        {
          label: 'Lineup',
          description: 'Who is playing. Pick DJs who already have a profile, or press + to add a new DJ.',
          fields: [
            {
              name: 'djs',
              type: 'relationship',
              relationTo: 'djs',
              hasMany: true,
              label: 'Lineup (DJ profiles)',
              admin: { description: 'In set order. Each one links to their profile on the site.' },
            },
            {
              name: 'lineup',
              type: 'array',
              label: 'Other artists',
              labels: { singular: 'Artist', plural: 'Other artists' },
              admin: { description: "Names without a DJ profile. They're listed after the DJs above." },
              fields: [{ name: 'name', type: 'text', required: true }],
            },
          ],
        },
        {
          label: 'Tickets',
          description:
            'Sell tickets on the Cirque site by adding ticket tiers below, or paste a link to tickets sold somewhere else.',
          fields: [
            {
              name: 'ticketTiers',
              type: 'join',
              collection: 'ticket-tiers',
              on: 'event',
              label: 'Ticket tiers',
              admin: { defaultColumns: ['name', 'price', 'capacity', 'maxPerBuyer', 'active'] },
            },
            {
              name: 'ticketUrl',
              type: 'text',
              label: 'Ticket link (if sold somewhere else)',
              validate: validateUrl,
            },
            // Both show only while the guest list feature is on.
            {
              name: 'addGuests',
              type: 'ui',
              admin: { components: { Field: '/components/admin/AddGuestsField#AddGuestsField' } },
            },
            {
              name: 'guests',
              type: 'join',
              collection: 'guests',
              on: 'event',
              label: 'Guest list',
              defaultLimit: 50,
              defaultSort: 'name',
              access: { read: async ({ req }) => isAdminUser(req.user) && (await isFeatureOn(req.payload, 'guestList')) },
              admin: { defaultColumns: ['name', 'plusOnes', 'arrived', 'note'] },
            },
          ],
        },
        {
          label: 'Photos & money',
          fields: [
            {
              name: 'gallery',
              type: 'join',
              collection: 'galleries',
              on: 'event',
              label: 'Photo gallery',
              admin: {
                description: 'Made automatically once the event has ended. Open it to add photos.',
                defaultColumns: ['title', 'updatedAt'],
              },
            },
            {
              name: 'money',
              type: 'join',
              collection: 'ledger-entries',
              on: 'event',
              label: 'Income and expenses',
              // Joins show 10 rows unless told otherwise; a big night can have more lines than that.
              defaultLimit: 100,
              admin: {
                description: 'Artist fees, venue costs, door takings and anything else for this event.',
                defaultColumns: ['date', 'type', 'category', 'description', 'amount'],
              },
            },
          ],
        },
      ],
    },
  ],
}
