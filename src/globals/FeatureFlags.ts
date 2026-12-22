import type { GlobalConfig } from 'payload'

import { GROUPS } from '../lib/admin/groups'
import { FEATURES, isFeatureKey } from '../lib/featureFlags'
import { isSuperAdmin, superAdminOnly } from '../lib/ticketing/access'

export const FeatureFlags: GlobalConfig = {
  slug: 'feature-flags',
  label: 'Features',
  admin: {
    group: GROUPS.people,
    hidden: ({ user }) => !isSuperAdmin(user as { role?: string | null } | null),
    description: 'Switch features on or off for this site. Changes go live when you save. Only super admins see this page.',
  },
  access: { read: superAdminOnly, update: superAdminOnly },
  fields: [
    {
      // A list of what's on, not a column per feature, so adding a feature needs no migration.
      name: 'enabled',
      type: 'select',
      hasMany: true,
      label: 'Features',
      options: Object.entries(FEATURES).map(([value, { label }]) => ({ value, label })),
      // Forget features that have since been removed from the code, or nothing could be saved.
      hooks: { beforeValidate: [({ value }) => (Array.isArray(value) ? value.filter(isFeatureKey) : value)] },
      admin: { components: { Field: '/components/admin/FeatureSwitches#FeatureSwitches' } },
    },
  ],
}
