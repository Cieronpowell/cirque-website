import type { CollectionConfig } from 'payload'

import { whenFeatureOn } from '../../lib/featureFlags'
import { adminOnly } from '../../lib/ticketing/access'

/**
 * One run sheet per event, edited on the event's Run sheet tab. Saves go through
 * /api/run-sheet/:eventId (src/lib/plan/endpoints.ts), which checks them, so nothing writes here directly.
 */
export const RunSheets: CollectionConfig = {
  slug: 'run-sheets',
  labels: { singular: 'Run sheet', plural: 'Run sheets' },
  admin: { group: false, hidden: true },
  // Reading also decides whether an event shows its Run sheet tab.
  access: { read: whenFeatureOn('runSheet', adminOnly), create: () => false, update: () => false, delete: () => false },
  fields: [
    { name: 'event', type: 'relationship', relationTo: 'events', required: true, unique: true, index: true },
    { name: 'items', type: 'json', required: true },
    // Goes up by one on every save, so two people editing at once can't undo each other.
    { name: 'rev', type: 'number', required: true, defaultValue: 1 },
    // The secret part of the crew link. Empty while there is no link.
    { name: 'shareKey', type: 'text', index: true },
  ],
}
