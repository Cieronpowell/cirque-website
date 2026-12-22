import type { CollectionConfig, Field } from 'payload'

import { CONTACT_KINDS, CONTACT_LINKS, kindFromLinks, linkFromQuery } from '../lib/admin/contactDetails'
import { contactsAccess } from '../lib/admin/contactsAccess'
import { GROUPS } from '../lib/admin/groups'
import { validateUrl } from '../lib/validators'

const LINK_LABELS = { venues: 'Venues', djs: 'DJs', teamMembers: 'Team members' } as const

/**
 * The contacts book: how to reach the people and companies the Cirque works with. Private to admins.
 * A contact can be linked to any number of venues, DJs and team members, or to nothing at all
 * (a production company, a supplier).
 */
export const Contacts: CollectionConfig = {
  slug: 'contacts',
  labels: { singular: 'Contact', plural: 'Contacts' },
  admin: {
    group: GROUPS.people,
    useAsTitle: 'name',
    defaultColumns: ['name', 'phone', 'kind', 'email', 'related'],
    listSearchableFields: ['name', 'company', 'role', 'email', 'phone'],
    components: { beforeListTable: ['/components/admin/ContactKinds#ContactKinds'] },
    description:
      'Phone numbers, emails and notes for venues, DJs, the team, production companies, suppliers and anyone else. Only admins see these. They never appear on the site.',
  },
  access: { read: contactsAccess, create: contactsAccess, update: contactsAccess, delete: contactsAccess },
  defaultSort: 'name',
  hooks: {
    beforeValidate: [
      ({ data, originalDoc }) => {
        if (!data) return data
        const kind = data.kind === undefined ? originalDoc?.kind : data.kind
        // Saved with no links, so it became Other: pick again once it gets its first link. Someone
        // who chose Other for a contact that already has links keeps it.
        const firstLinks = kind === 'other' && originalDoc?.kind === 'other' && kindFromLinks(originalDoc) === 'other'
        return kind && !firstLinks ? data : { ...data, kind: kindFromLinks({ ...originalDoc, ...data }) }
      },
    ],
  },
  fields: [
    {
      name: 'related',
      type: 'ui',
      label: 'Linked to',
      admin: {
        components: {
          Field: '/components/admin/ContactSummary#ContactSummary',
          Cell: '/components/admin/RelatedPagesCell#RelatedPagesCell',
        },
      },
    },
    {
      type: 'row',
      fields: [
        { name: 'name', type: 'text', required: true, admin: { width: '50%', description: 'A person or a company.' } },
        {
          name: 'kind',
          type: 'select',
          label: 'Type',
          index: true,
          options: CONTACT_KINDS.map(({ value, label }) => ({ value, label })),
          admin: { width: '50%', description: 'Leave blank to set it from what they are linked to.' },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'company', type: 'text', admin: { width: '50%', placeholder: 'Who they work for' } },
        { name: 'role', type: 'text', label: 'What they do', admin: { width: '50%', placeholder: 'Bar manager, sound tech, bookings...' } },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'phone',
          type: 'text',
          admin: { width: '50%', placeholder: '604-555-0100', components: { Cell: '/components/admin/ContactCells#PhoneCell' } },
        },
        { name: 'email', type: 'email', admin: { width: '50%', components: { Cell: '/components/admin/ContactCells#EmailCell' } } },
      ],
    },
    { name: 'website', type: 'text', label: 'Website or social link', validate: validateUrl, admin: { placeholder: 'https://...' } },
    { name: 'notes', type: 'textarea', admin: { description: 'Best time to call, rates, anything worth remembering.' } },
    {
      type: 'collapsible',
      label: 'Linked to',
      admin: { description: 'Optional. The contact then shows on those pages too.' },
      fields: CONTACT_LINKS.map(
        ({ field, collection, param }): Field => ({
          name: field,
          type: 'relationship',
          relationTo: collection,
          hasMany: true,
          label: LINK_LABELS[field],
          // "Add a contact" on a venue, DJ or team member opens this form with ?venue=4.
          defaultValue: ({ req }) => linkFromQuery(req?.query, param),
        }),
      ),
    },
  ],
}
