import type { CollectionConfig } from 'payload'

import { adminOnly } from '../lib/ticketing/access'

export const Gallery: CollectionConfig = {
  slug: 'gallery',
  labels: { singular: 'Gallery photo', plural: 'Gallery' },
  admin: {
    useAsTitle: 'caption',
    defaultColumns: ['image', 'caption', 'event', 'takenAt'],
    description: 'Photos shown on the Gallery page, newest first.',
  },
  access: { read: () => true, create: adminOnly, update: adminOnly, delete: adminOnly },
  defaultSort: '-takenAt',
  fields: [
    { name: 'image', type: 'upload', relationTo: 'media', required: true },
    { name: 'caption', type: 'text' },
    { name: 'event', type: 'relationship', relationTo: 'events' },
    { name: 'takenAt', type: 'date', admin: { position: 'sidebar' } },
    { name: 'photographer', type: 'text', admin: { position: 'sidebar' } },
  ],
}
