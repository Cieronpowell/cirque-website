import type { CollectionConfig } from 'payload'

export const Subscribers: CollectionConfig = {
  slug: 'subscribers',
  labels: { singular: 'Signup', plural: 'Signups' },
  admin: {
    useAsTitle: 'email',
    defaultColumns: ['email', 'name', 'source', 'createdAt'],
    description: 'People who joined the mailing list from the site. Export with the list view.',
  },
  access: {
    // Signups come in through the site's server action, never straight from the public API.
    create: ({ req }) => Boolean(req.user),
    read: ({ req }) => Boolean(req.user),
    update: ({ req }) => Boolean(req.user),
    delete: ({ req }) => Boolean(req.user),
  },
  fields: [
    { name: 'email', type: 'email', required: true, unique: true },
    { name: 'name', type: 'text' },
    {
      name: 'source',
      type: 'select',
      defaultValue: 'homepage',
      options: ['homepage', 'signup-page', 'admin'],
    },
  ],
  timestamps: true,
}
