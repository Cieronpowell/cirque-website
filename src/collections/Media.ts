import type { CollectionConfig } from 'payload'

import { adminOnly } from '../lib/ticketing/access'

export const Media: CollectionConfig = {
  slug: 'media',
  access: {
    read: () => true,
    create: adminOnly,
    update: adminOnly,
    delete: adminOnly,
  },
  admin: {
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
