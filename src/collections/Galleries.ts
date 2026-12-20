import type { CollectionConfig } from 'payload'

import { adminOnly } from '../lib/ticketing/access'

export const Galleries: CollectionConfig = {
  slug: 'galleries',
  labels: { singular: 'Gallery', plural: 'Galleries' },
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'event', 'updatedAt'],
    description:
      'Photo galleries. One is created automatically for every published event: open it after the night and add photos. ' +
      'A gallery shows on the Gallery page and at the bottom of its event page once it has photos.',
  },
  access: { read: () => true, create: adminOnly, update: adminOnly, delete: adminOnly },
  defaultSort: '-createdAt',
  fields: [
    { name: 'title', type: 'text', required: true },
    {
      name: 'event',
      type: 'relationship',
      relationTo: 'events',
      unique: true,
      index: true,
      admin: { position: 'sidebar', description: 'The event these photos are from. Each event has one gallery.' },
    },
    {
      name: 'cover',
      type: 'upload',
      relationTo: 'media',
      admin: { position: 'sidebar', description: 'Shown on the Gallery page. Leave empty to use the first photo.' },
    },
    { name: 'photographer', type: 'text', admin: { position: 'sidebar' } },
    {
      name: 'photos',
      type: 'array',
      labels: { singular: 'Photo', plural: 'Photos' },
      admin: { initCollapsed: true },
      fields: [
        { name: 'image', type: 'upload', relationTo: 'media', required: true },
        { name: 'caption', type: 'text' },
      ],
    },
  ],
}
