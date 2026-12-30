import type { GlobalConfig } from 'payload'

import { GROUPS } from '../lib/admin/groups'
import { defaultRides } from '../lib/defaults'
import { whenFeatureOn } from '../lib/featureFlags'
import { adminOnly } from '../lib/ticketing/access'
import { validatePhone, validateUrl } from '../lib/validators'

/** The taxis and buses listed on an event's page on the night. */
export const GettingHome: GlobalConfig = {
  slug: 'getting-home',
  label: 'Getting home',
  admin: { group: GROUPS.website, description: "How guests get home. Shown on an event's page on the night, under who is playing." },
  access: { read: whenFeatureOn('tonight', adminOnly), update: whenFeatureOn('tonight', adminOnly) },
  fields: [
    {
      name: 'rides',
      type: 'array',
      label: 'Taxis and buses',
      labels: { singular: 'Ride', plural: 'Rides' },
      maxRows: 8,
      defaultValue: () => defaultRides.map((r) => ({ ...r })),
      admin: { description: 'In the order guests see them. Remove them all to hide this part.' },
      fields: [
        { name: 'name', type: 'text', required: true },
        { name: 'details', type: 'text', maxLength: 160, admin: { description: 'One short line, e.g. where to catch it.' } },
        {
          type: 'row',
          fields: [
            { name: 'phone', type: 'text', validate: validatePhone, admin: { width: '50%', description: 'Guests tap it to call.' } },
            { name: 'link', type: 'text', validate: validateUrl, admin: { width: '50%', description: 'A web page, e.g. bus times.' } },
          ],
        },
      ],
    },
  ],
}
