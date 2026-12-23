import type { CollectionConfig } from 'payload'
import { GROUPS } from '../lib/admin/groups'

import { adminOnly } from '../lib/ticketing/access'

export const Subscribers: CollectionConfig = {
  slug: 'subscribers',
  labels: { singular: 'Signup', plural: 'Signups' },
  admin: {
    group: GROUPS.people,
    useAsTitle: 'email',
    defaultColumns: ['email', 'name', 'source', 'createdAt', 'unsubscribedAt'],
    description: 'People who joined the mailing list from the site, and those who have since left it.',
    components: { beforeListTable: ['/components/admin/NewsletterExport#NewsletterExport'] },
  },
  access: {
    // Signups come in through the site's server action, never straight from the public API.
    create: adminOnly,
    read: adminOnly,
    update: adminOnly,
    delete: adminOnly,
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
    {
      name: 'unsubscribedAt',
      label: 'Unsubscribed',
      type: 'date',
      admin: {
        description:
          'When they left the mailing list. Set by the unsubscribe link in emails. If someone asks you directly, fill it in for them.',
      },
    },
  ],
  timestamps: true,
}
