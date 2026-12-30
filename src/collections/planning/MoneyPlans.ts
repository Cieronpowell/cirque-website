import type { CollectionConfig } from 'payload'

import { whenFeatureOn } from '../../lib/featureFlags'
import { adminOnly } from '../../lib/ticketing/access'

/**
 * One money forecast per event, edited on the event's Forecast tab. Saves go through
 * /api/money-plan/:eventId (src/lib/plan/endpoints.ts), which checks them, so nothing writes here directly.
 */
export const MoneyPlans: CollectionConfig = {
  slug: 'money-plans',
  labels: { singular: 'Money forecast', plural: 'Money forecasts' },
  admin: { group: false, hidden: true },
  // Reading also decides whether an event shows its Forecast tab.
  access: { read: whenFeatureOn('moneyForecast', adminOnly), create: () => false, update: () => false, delete: () => false },
  fields: [
    { name: 'event', type: 'relationship', relationTo: 'events', required: true, unique: true, index: true },
    { name: 'plan', type: 'json', required: true },
    // Goes up by one on every save, so two people editing at once can't undo each other.
    { name: 'rev', type: 'number', required: true, defaultValue: 1 },
  ],
}
