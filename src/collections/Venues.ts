import type { CollectionConfig, FieldAccess } from 'payload'
import { GROUPS } from '../lib/admin/groups'

import { adminOnly, isAdminUser } from '../lib/ticketing/access'

import { contactsJoin } from '../lib/admin/contactsField'
import { slugField } from '../lib/slugField'
import { validateUrl } from '../lib/validators'

/** Team notes hold people's phone numbers, so neither the public nor door staff see them. */
const teamOnly: FieldAccess = ({ req }) => isAdminUser(req.user)

export const Venues: CollectionConfig = {
  slug: 'venues',
  admin: {
    group: GROUPS.events,
    useAsTitle: 'name',
    defaultColumns: ['name', 'city', 'capacity', 'updatedAt'],
    components: {
      views: {
        edit: {
          overview: {
            Component: '/components/admin/VenueOverview#VenueOverview',
            path: '/overview',
            tab: { label: 'Overview', href: '/overview', order: 50 },
          },
        },
      },
    },
    description: 'Places the Cirque puts on events. Each one gets its own page listing what is on there.',
  },
  access: { read: () => true, create: adminOnly, update: adminOnly, delete: adminOnly },
  defaultSort: 'name',
  fields: [
    { name: 'name', type: 'text', required: true },
    slugField('name', 'venue'),
    { name: 'photo', type: 'upload', relationTo: 'media' },
    {
      type: 'row',
      fields: [
        { name: 'address', type: 'text', admin: { width: '50%', placeholder: '4295 Blackcomb Way' } },
        { name: 'city', type: 'text', defaultValue: 'Whistler, BC', admin: { width: '50%' } },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'capacity',
          type: 'number',
          min: 0,
          admin: { width: '50%', description: 'How many people the room holds.' },
        },
        {
          name: 'mapUrl',
          type: 'text',
          label: 'Map link',
          validate: validateUrl,
          admin: { width: '50%', description: 'Leave blank to search the map for the address.' },
        },
      ],
    },
    {
      name: 'teamNotes',
      type: 'group',
      label: 'Team notes',
      admin: { description: 'Only the team sees these. They never appear on the site.' },
      access: { read: teamOnly },
      fields: [
        { name: 'contact', type: 'textarea', admin: { description: 'Who to call, and how.' } },
        {
          type: 'row',
          fields: [
            { name: 'loadIn', type: 'text', label: 'Load-in', admin: { width: '50%', placeholder: 'Back door, from 6pm' } },
            { name: 'curfew', type: 'text', admin: { width: '50%', placeholder: '2am, music off at 1:45' } },
          ],
        },
        { name: 'notes', type: 'textarea', label: 'Anything else' },
      ],
    },
    contactsJoin('venues'),
    {
      name: 'events',
      type: 'join',
      collection: 'events',
      on: 'venue',
      label: 'Events here',
      admin: { defaultColumns: ['title', 'date', '_status'] },
    },
  ],
}
