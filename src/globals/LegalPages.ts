import type { GlobalConfig } from 'payload'

import { GROUPS } from '../lib/admin/groups'
import { defaultLegalDate, defaultLegalEmail, defaultPrivacy, defaultTerms } from '../lib/legal/defaults'
import { adminOnly } from '../lib/ticketing/access'

export const LegalPages: GlobalConfig = {
  slug: 'legal-pages',
  label: 'Privacy and terms',
  admin: {
    group: GROUPS.website,
    description:
      'The Privacy and Terms pages. Fans see them once a super admin switches on "Privacy and terms pages" under People → Features, so fill in the details below first.',
  },
  // Not behind the feature switch: the details have to be filled in before it goes on.
  access: { read: adminOnly, update: adminOnly },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'legalName',
          label: 'Legal business name',
          type: 'text',
          admin: { width: '50%', description: 'The registered company or owner name. BC law asks for it when you sell online.' },
        },
        {
          name: 'mailingAddress',
          type: 'text',
          admin: { width: '50%', description: 'A PO box is fine. Blank hides it.' },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'privacyOfficer',
          type: 'text',
          admin: { width: '50%', description: 'The person who answers privacy questions. BC law asks every business to have one.' },
        },
        {
          name: 'email',
          label: 'Contact email',
          type: 'email',
          // Functions, here and below, so the starting values aren't written into the database schema.
          defaultValue: () => defaultLegalEmail,
          admin: { width: '50%', description: 'For privacy and order questions. Shown on both pages.' },
        },
      ],
    },
    {
      name: 'updatedOn',
      label: 'Last updated',
      type: 'date',
      defaultValue: () => defaultLegalDate,
      admin: { description: 'Shown at the top of both pages. Change it when you change the text.', date: { pickerAppearance: 'dayOnly' } },
    },
    { name: 'privacy', label: 'Privacy page', type: 'richText', defaultValue: defaultPrivacy },
    {
      name: 'terms',
      label: 'Terms page',
      type: 'richText',
      defaultValue: defaultTerms,
      admin: {
        description: 'The refund policy from Ticketing settings, and the returns policy from Merch settings, are added underneath by themselves.',
      },
    },
  ],
}
