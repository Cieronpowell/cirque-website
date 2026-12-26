import type { CollectionConfig } from 'payload'
import { GROUPS } from '../lib/admin/groups'

import { adminOnly, publishedOnly } from '../lib/ticketing/access'

import { slugField } from '../lib/slugField'

export const Pages: CollectionConfig = {
  slug: 'pages',
  admin: {
    group: GROUPS.website,
    useAsTitle: 'title',
    defaultColumns: ['title', 'slug', '_status'],
    description: 'Simple content pages. The page with slug "about" is the About page; the people on it are under Team members.',
  },
  access: {
    read: publishedOnly,
    readVersions: adminOnly,
    create: adminOnly,
    update: adminOnly,
    delete: adminOnly,
  },
  versions: { drafts: true },
  fields: [
    { name: 'title', type: 'text', required: true },
    slugField('title', 'page'),
    { name: 'intro', type: 'textarea' },
    { name: 'heroImage', type: 'upload', relationTo: 'media' },
    { name: 'content', type: 'richText' },
  ],
}
