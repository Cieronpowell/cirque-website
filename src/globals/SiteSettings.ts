import type { GlobalConfig } from 'payload'
import { GROUPS } from '../lib/admin/groups'

import { adminOnly } from '../lib/ticketing/access'

import { defaultCategories, defaultInstagram } from '../lib/defaults'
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
      defaultValue: () => defaultCategories.map((c) => ({ ...c })),
      admin: { description: 'The cards under the Cirque sign on the homepage, up to four. Remove them all to hide the row.' },
      fields: [
        { name: 'title', type: 'text', required: true },
        { name: 'subtitle', type: 'text' },
        {
          name: 'icon',
          type: 'select',
          required: true,
          // The cards no longer show icons. Kept, with a value for new cards, so the database doesn't change.
          defaultValue: () => 'disco',
          admin: { hidden: true },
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
      admin: { description: 'Text above the signup form. Leave a line blank to hide it.' },
      fields: [
        { name: 'heading', type: 'text', defaultValue: 'Stay in the loop' },
        { name: 'subheading', type: 'text', defaultValue: 'Events, lineups, promos & more' },
      ],
    },
    {
      name: 'socials',
      type: 'group',
      admin: { description: 'Icons on the homepage, sign up page and footer. Leave one blank to hide it.' },
      fields: [
        // A function, so the default isn't written into the database schema (changing it would mean a migration).
        { name: 'instagram', type: 'text', defaultValue: () => defaultInstagram, validate: validateUrl },
        { name: 'soundcloud', type: 'text', validate: validateUrl },
        { name: 'spotify', type: 'text', validate: validateUrl },
        { name: 'youtube', type: 'text', validate: validateUrl },
      ],
    },
  ],
}
