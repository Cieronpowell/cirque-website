import type { GlobalConfig } from 'payload'
import { GROUPS } from '../lib/admin/groups'

import { adminOnly } from '../lib/ticketing/access'

import { validateLink, validateUrl } from '../lib/validators'

export const SiteSettings: GlobalConfig = {
  slug: 'site-settings',
  label: 'Site settings',
  access: { read: () => true, update: adminOnly },
  admin: { group: GROUPS.website, description: 'Homepage text, category cards and social links.' },
  fields: [
    {
      name: 'tagline',
      type: 'text',
      defaultValue: 'Music ✶ Events ✶ Promotions ✶ Whistler',
      // No longer shown on the homepage (removed 2026-12-20). Kept so the database doesn't change.
      admin: { hidden: true },
    },
    { name: 'heroImage', type: 'upload', relationTo: 'media', admin: { description: 'Optional crowd/stage photo behind the big top.' } },
    {
      name: 'categories',
      type: 'array',
      maxRows: 4,
      admin: { description: 'The four cards under the hero.' },
      fields: [
        { name: 'title', type: 'text', required: true },
        { name: 'subtitle', type: 'text' },
        {
          name: 'icon',
          type: 'select',
          required: true,
          options: [
            { label: 'Disco ball', value: 'disco' },
            { label: 'Big top', value: 'tent' },
            { label: 'Megaphone', value: 'megaphone' },
            { label: 'Juggler', value: 'juggler' },
          ],
        },
        { name: 'link', type: 'text', defaultValue: '/events', validate: validateLink },
      ],
    },
    {
      name: 'newsletter',
      type: 'group',
      fields: [
        { name: 'heading', type: 'text', defaultValue: 'Stay in the loop' },
        { name: 'subheading', type: 'text', defaultValue: 'Events, lineups, promos & more' },
      ],
    },
    {
      name: 'socials',
      type: 'group',
      fields: [
        { name: 'instagram', type: 'text', validate: validateUrl },
        { name: 'soundcloud', type: 'text', validate: validateUrl },
        { name: 'spotify', type: 'text', validate: validateUrl },
        { name: 'youtube', type: 'text', validate: validateUrl },
      ],
    },
  ],
}
