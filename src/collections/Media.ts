import type { Access, CollectionConfig } from 'payload'
import { GROUPS } from '../lib/admin/groups'

import { adminOnly, isAdminUser } from '../lib/ticketing/access'

/**
 * Visitors can open any file used on the site, but not team-only ones such as receipts. They also
 * can't list the library over the API: that would show posters of events not announced yet.
 */
export const readMedia: Access = ({ req, isReadingStaticFile }) => {
  if (isAdminUser(req.user)) return true
  const listing = req.payloadAPI === 'REST' && req.routeParams?.collection === 'media' && !isReadingStaticFile
  return listing ? false : { private: { not_equals: true } }
}

export const Media: CollectionConfig = {
  slug: 'media',
  labels: { singular: 'Photo or file', plural: 'Photos & files' },
  access: {
    read: readMedia,
    create: adminOnly,
    update: adminOnly,
    delete: adminOnly,
  },
  admin: {
    group: GROUPS.website,
    components: { beforeListTable: ['/components/admin/BulkUploadLink#MediaBulkUploadLink'] },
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
    {
      name: 'private',
      type: 'checkbox',
      label: 'Team only',
      defaultValue: false,
      index: true,
      admin: {
        position: 'sidebar',
        description: 'Only admins can open this file. Ticked for you on receipts. Never tick it on a photo used on the site.',
        components: { Cell: '/components/admin/PlainCells#YesNoCell' },
      },
    },
  ],
  upload: true,
}
