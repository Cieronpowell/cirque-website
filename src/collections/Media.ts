import type { CollectionConfig } from 'payload'
import { GROUPS } from '../lib/admin/groups'

import { adminOnly } from '../lib/ticketing/access'

export const Media: CollectionConfig = {
  slug: 'media',
  labels: { singular: 'Photo or file', plural: 'Photos & files' },
  access: {
    read: () => true,
    create: adminOnly,
    update: adminOnly,
    delete: adminOnly,
  },
  admin: {
    group: GROUPS.website,
    defaultColumns: ['filename', 'alt', 'djs', 'updatedAt'],
    description: 'Every photo and file on the site. Tag the DJs in a photo and it shows on their profile.',
  },
  fields: [
    {
      name: 'alt',
      type: 'text',
      required: true,
    },
    {
      name: 'djs',
      type: 'relationship',
      relationTo: 'djs',
      hasMany: true,
      label: 'DJs in this photo',
      admin: { description: 'Tagged photos appear in the Photos section of each DJ’s profile.' },
    },
  ],
  upload: true,
}
