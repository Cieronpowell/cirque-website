import type { CollectionConfig } from 'payload'

import { ALERT_KINDS } from '../lib/alerts/kinds'
import { GROUPS } from '../lib/admin/groups'
import { whenFeatureOn } from '../lib/featureFlags'
import { adminOnly } from '../lib/ticketing/access'

/** Things that went wrong on the site (src/lib/alerts). The site adds them; staff mark them as fixed. */
export const Alerts: CollectionConfig = {
  slug: 'alerts',
  labels: { singular: 'Problem', plural: 'Problems' },
  admin: {
    group: GROUPS.website,
    useAsTitle: 'title',
    defaultColumns: ['title', 'kind', 'status', 'lastSeenAt'],
    listSearchableFields: ['title', 'detail'],
    description: 'Emails, payments and other jobs that failed on the site. Set Status to Fixed once one is sorted.',
  },
  access: {
    read: whenFeatureOn('problemAlerts', adminOnly),
    create: () => false,
    update: whenFeatureOn('problemAlerts', adminOnly),
    delete: whenFeatureOn('problemAlerts', adminOnly),
  },
  defaultSort: '-lastSeenAt',
  timestamps: true,
  fields: [
    { name: 'open', type: 'ui', admin: { components: { Field: '/components/admin/AlertLink#AlertLink' } } },
    { name: 'title', type: 'text', label: 'What happened', required: true, admin: { readOnly: true } },
    { name: 'detail', type: 'textarea', label: 'What to do', admin: { readOnly: true } },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'open',
      index: true,
      options: [
        { label: 'Needs fixing', value: 'open' },
        { label: 'Fixed', value: 'fixed' },
      ],
      admin: { position: 'sidebar' },
    },
    {
      name: 'kind',
      type: 'select',
      label: 'About',
      required: true,
      index: true,
      options: [...ALERT_KINDS],
      admin: { readOnly: true, position: 'sidebar' },
    },
    { name: 'count', type: 'number', label: 'Times it happened', defaultValue: 1, admin: { readOnly: true, position: 'sidebar' } },
    {
      name: 'lastSeenAt',
      type: 'date',
      label: 'Last happened',
      admin: { readOnly: true, position: 'sidebar', date: { pickerAppearance: 'dayAndTime' } },
    },
    {
      name: 'emailedAt',
      type: 'date',
      label: 'Emailed',
      index: true,
      admin: { readOnly: true, position: 'sidebar', date: { pickerAppearance: 'dayAndTime' } },
    },
    { name: 'key', type: 'text', required: true, index: true, admin: { hidden: true } },
    { name: 'link', type: 'text', admin: { hidden: true } },
  ],
}
