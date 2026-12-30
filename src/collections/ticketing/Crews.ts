import type { CollectionConfig } from 'payload'
import { GROUPS } from '../../lib/admin/groups'

import { MAX_CREW_NAME } from '../../lib/crews/names'
import { whenFeatureOn } from '../../lib/featureFlags'
import { adminOnly } from '../../lib/ticketing/access'

const crewAdmins = whenFeatureOn('crews', adminOnly)

export const Crews: CollectionConfig = {
  slug: 'crews',
  admin: {
    group: GROUPS.tickets,
    useAsTitle: 'name',
    defaultColumns: ['name', 'event', 'createdAt'],
    listSearchableFields: ['name', 'code'],
    description: 'Friends who bought together through one link. Fans start these themselves. You can change a name you don’t like.',
  },
  // Fans see a crew through its link, never the collection.
  access: { read: crewAdmins, create: () => false, update: crewAdmins, delete: crewAdmins },
  timestamps: true,
  fields: [
    { name: 'name', type: 'text', required: true, maxLength: MAX_CREW_NAME },
    { name: 'event', type: 'relationship', relationTo: 'events', required: true, index: true, admin: { readOnly: true } },
    // The order's number, not a link: orders already link to crews, and tables linked both ways can't be restored from a backup.
    { name: 'startedBy', type: 'text', label: 'Started by order', admin: { readOnly: true } },
    { name: 'code', type: 'text', required: true, unique: true, label: 'Link code', admin: { readOnly: true, position: 'sidebar' } },
    {
      name: 'orders',
      type: 'join',
      collection: 'orders',
      on: 'crew',
      label: 'Orders in this crew',
      admin: { allowCreate: false, defaultColumns: ['orderNumber', 'crewName', 'buyerName', 'status'] },
    },
  ],
}
