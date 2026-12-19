import type { GlobalConfig } from 'payload'

export const SiteSettings: GlobalConfig = {
  slug: 'site-settings',
  label: 'Site settings',
  access: { read: () => true },
  admin: { description: 'Homepage text, category cards and social links.' },
  fields: [
    {
      name: 'tagline',
      type: 'text',
      defaultValue: 'Music ✶ Events ✶ Promotions ✶ Whistler',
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
        { name: 'link', type: 'text', defaultValue: '/events' },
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
        { name: 'instagram', type: 'text' },
        { name: 'soundcloud', type: 'text' },
        { name: 'spotify', type: 'text' },
        { name: 'youtube', type: 'text' },
      ],
    },
  ],
}
