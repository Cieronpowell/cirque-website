import type { GlobalConfig } from 'payload'

import { DEFAULT_DESIGN, DESIGNS, isDesignKey } from '../designs/list'
import { GROUPS } from '../lib/admin/groups'
import { isSuperAdmin, superAdminOnly } from '../lib/ticketing/access'

export const HomepageDesign: GlobalConfig = {
  slug: 'homepage-design',
  label: 'Homepage design',
  admin: {
    group: GROUPS.website,
    hidden: ({ user }) => !isSuperAdmin(user as { role?: string | null } | null),
    description:
      'Pick the homepage fans see. It goes live when you save, and your events, photos and text stay the same in every design. Anyone whose device asks for less motion always gets the basic site. Only super admins see this page.',
  },
  access: { read: superAdminOnly, update: superAdminOnly },
  fields: [
    {
      // Options live in the code, not the database, so adding a design needs no migration.
      name: 'design',
      type: 'select',
      required: true,
      defaultValue: DEFAULT_DESIGN,
      options: Object.entries(DESIGNS).map(([value, { label }]) => ({ value, label })),
      // A design since removed from the code counts as the basic site, or the page couldn't be saved.
      hooks: { beforeValidate: [({ value }) => (value === undefined || isDesignKey(value) ? value : DEFAULT_DESIGN)] },
      admin: { components: { Field: '/components/admin/DesignPicker#DesignPicker' } },
    },
  ],
}
