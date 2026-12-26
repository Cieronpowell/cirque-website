import type { CollectionConfig, Where } from 'payload'
import { GROUPS } from '../lib/admin/groups'

import { adminOnly, isAdminUser } from '../lib/ticketing/access'

const publicGalleryWhere: Where = {
  or: [{ event: { exists: false } }, { 'event._status': { equals: 'published' } }],
}

export const Galleries: CollectionConfig = {
  slug: 'galleries',
  labels: { singular: 'Gallery', plural: 'Galleries' },
  admin: {
    group: GROUPS.events,
    useAsTitle: 'title',
    defaultColumns: ['title', 'event', 'updatedAt'],
    description:
      'Photo galleries. One is created automatically for each published event once it has ended: open it and add photos. ' +
      'A gallery shows on the Gallery page and at the bottom of its event page once it has photos.',
  },
  access: {
    // Everyone but admins sees galleries of published events (or with no event), never a draft event's photos.
    read: ({ req }) => (isAdminUser(req.user) ? true : publicGalleryWhere),
    create: adminOnly,
    update: adminOnly,
    delete: adminOnly,
  },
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
      name: 'bulkUpload',
      type: 'ui',
      admin: { components: { Field: '/components/admin/BulkUploadLink#GalleryBulkUploadLink' } },
    },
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
