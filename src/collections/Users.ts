import type { CollectionConfig } from 'payload'
import { GROUPS } from '../lib/admin/groups'

import { adminOnly, isAdminUser } from '../lib/ticketing/access'

export const Users: CollectionConfig = {
  slug: 'users',
  labels: { singular: 'Team login', plural: 'Team logins' },
  admin: {
    group: GROUPS.people,
    useAsTitle: 'email',
    defaultColumns: ['email', 'role'],
    description: 'Admin logins. Door staff logins can only use the door scanner at /door.',
  },
  auth: true,
  access: {
    // Door staff can't open the admin panel at all.
    admin: ({ req }) => isAdminUser(req.user),
    create: adminOnly,
    read: ({ req }) => (isAdminUser(req.user) ? true : req.user ? { id: { equals: req.user.id } } : false),
    update: ({ req }) => (isAdminUser(req.user) ? true : req.user ? { id: { equals: req.user.id } } : false),
    delete: adminOnly,
  },
  fields: [
    // Email added by default
    {
      name: 'role',
      type: 'select',
      defaultValue: 'admin',
      options: [
        { label: 'Admin (everything)', value: 'admin' },
        { label: 'Door staff (scanner only)', value: 'door' },
      ],
      access: { update: ({ req }) => isAdminUser(req.user) },
      admin: { position: 'sidebar' },
    },
  ],
}
