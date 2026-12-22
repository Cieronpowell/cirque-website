import type { CollectionConfig } from 'payload'
import { GROUPS } from '../lib/admin/groups'

import { adminOnly } from '../lib/ticketing/access'

import { DJ_LINKS } from '../lib/djs'
import { contactsJoin } from '../lib/admin/contactsField'
import { slugField } from '../lib/slugField'
import { validateUrl } from '../lib/validators'

export const DJs: CollectionConfig = {
  slug: 'djs',
  labels: { singular: 'DJ', plural: 'DJs' },
  admin: {
    group: GROUPS.events,
    useAsTitle: 'name',
    defaultColumns: ['name', 'genres', 'resident', 'updatedAt'],
    components: {
      views: {
        edit: {
          overview: {
            Component: '/components/admin/DjOverview#DjOverview',
            path: '/overview',
            tab: { label: 'Overview', href: '/overview', order: 50 },
          },
        },
      },
    },
    description: 'DJ profiles. Each one gets its own page and appears on the DJs page. Add them to an event under Lineup.',
  },
  access: { read: () => true, create: adminOnly, update: adminOnly, delete: adminOnly },
  defaultSort: 'name',
  fields: [
    { name: 'name', type: 'text', required: true, admin: { description: 'Stage name, as it should appear on the site.' } },
    slugField('name', 'dj'),
    { name: 'photo', type: 'upload', relationTo: 'media' },
    {
      name: 'genres',
      type: 'text',
      hasMany: true,
      admin: { description: 'Type a genre and press Enter, e.g. House, Techno, Drum & Bass.', components: { Cell: '/components/admin/PlainCells#ListCell' } },
    },
    {
      type: 'row',
      fields: [
        { name: 'basedIn', type: 'text', label: 'Based in', admin: { width: '50%', placeholder: 'Whistler, BC' } },
        {
          name: 'resident',
          type: 'checkbox',
          label: 'Resident DJ',
          defaultValue: false,
          admin: { width: '50%', description: 'Residents are listed first and get a badge.', components: { Cell: '/components/admin/PlainCells#YesNoCell' } },
        },
      ],
    },
    { name: 'shortBio', type: 'textarea', maxLength: 200, admin: { description: 'One or two lines for the DJs page.' } },
    { name: 'bio', type: 'richText' },
    {
      name: 'links',
      type: 'group',
      label: 'Music and social links',
      fields: DJ_LINKS.map(({ key, label }) => ({
        name: key,
        type: 'text' as const,
        label,
        validate: validateUrl,
      })),
    },
    contactsJoin('djs'),
    {
      name: 'events',
      type: 'join',
      collection: 'events',
      on: 'djs',
      label: 'Events they play',
      admin: { defaultColumns: ['title', 'date', '_status'] },
    },
  ],
}
