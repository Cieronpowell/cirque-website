import type { GlobalConfig } from 'payload'

import { GROUPS } from '../lib/admin/groups'
import { whenFeatureOn } from '../lib/featureFlags'
import { adminOnly } from '../lib/ticketing/access'

export const AlertSettings: GlobalConfig = {
  slug: 'alert-settings',
  label: 'Problem alerts',
  admin: { group: GROUPS.website },
  access: { read: whenFeatureOn('problemAlerts', adminOnly), update: whenFeatureOn('problemAlerts', adminOnly) },
  fields: [
    {
      name: 'email',
      type: 'email',
      label: 'Email problems to',
      admin: {
        description:
          'Use the inbox that contact@ and support@ forward to, not a cirquewhis.com address, so alerts still arrive when ticket emails are down. Leave blank to only show problems on Home.',
      },
    },
  ],
}
