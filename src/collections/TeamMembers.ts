import type { CollectionConfig } from 'payload'
import { GROUPS } from '../lib/admin/groups'

import { adminOnly } from '../lib/ticketing/access'

import { contactsJoin } from '../lib/admin/contactsField'
import { validateUrl } from '../lib/validators'

export const TeamMembers: CollectionConfig = {
  slug: 'team-members',
  labels: { singular: 'Team member', plural: 'Team members' },
  admin: {
    group: GROUPS.website,
    useAsTitle: 'name',
    defaultColumns: ['name', 'role', 'photo'],
    description:
      'The people shown under "The team" on the About page. Drag the rows to change the order. This is not for admin logins; those are under Team logins.',
  },
  // Lets people drag rows in the list; the About page follows the same order.
  orderable: true,
  access: { read: () => true, create: adminOnly, update: adminOnly, delete: adminOnly },
  fields: [
    { name: 'name', type: 'text', required: true, admin: { description: 'As it should appear on the site.' } },
    { name: 'role', type: 'text', label: 'What they do', admin: { placeholder: 'Founder, bookings, door...' } },
    { name: 'photo', type: 'upload', relationTo: 'media', admin: { description: 'Shown as a square. Without one, their initials are shown.' } },
    { name: 'bio', type: 'textarea', maxLength: 300, admin: { description: 'A couple of lines about them.' } },
    { name: 'instagram', type: 'text', label: 'Instagram link', validate: validateUrl, admin: { placeholder: 'https://www.instagram.com/...' } },
    contactsJoin('teamMembers'),
  ],
}
