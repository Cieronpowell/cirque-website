import type { Field } from 'payload'

import type { CONTACT_LINKS } from './contactDetails'
import { canUseContacts } from './contactsAccess'

/** The Contacts table on a venue, DJ or team member. Only there for people who can use contacts. */
export const contactsJoin = (on: (typeof CONTACT_LINKS)[number]['field']): Field => ({
  name: 'contacts',
  type: 'join',
  collection: 'contacts',
  on,
  label: 'Contacts',
  access: { read: ({ req }) => canUseContacts(req) },
  admin: {
    description: 'Only admins see these. They never appear on the site.',
    defaultColumns: ['name', 'role', 'phone', 'email'],
  },
})
