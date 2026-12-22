import type { CollectionConfig } from 'payload'
import { GROUPS } from '../../lib/admin/groups'

import { whenFeatureOn } from '../../lib/featureFlags'
import { adminOnly } from '../../lib/ticketing/access'
import { MAX_PLUS_ONES, validateArrived, validatePlusOnes } from '../../lib/ticketing/guestList'

const guestAdmins = whenFeatureOn('guestList', adminOnly)

export const Guests: CollectionConfig = {
  slug: 'guests',
  labels: { singular: 'Guest', plural: 'Guest list' },
  admin: {
    group: GROUPS.tickets,
    useAsTitle: 'name',
    defaultColumns: ['name', 'plusOnes', 'arrived', 'note', 'event'],
    listSearchableFields: ['name', 'note'],
    description: "People who get in free. Add them on an event's Tickets tab; door staff check them in by name.",
  },
  // Names are private. Door staff look guests up through the door page, not the collection.
  access: { read: guestAdmins, create: guestAdmins, update: guestAdmins, delete: guestAdmins },
  defaultSort: 'name',
  fields: [
    { name: 'event', type: 'relationship', relationTo: 'events', required: true, index: true },
    { name: 'name', type: 'text', required: true, index: true },
    {
      type: 'row',
      fields: [
        {
          name: 'plusOnes',
          label: 'Plus',
          type: 'number',
          defaultValue: 0,
          min: 0,
          max: MAX_PLUS_ONES,
          validate: validatePlusOnes,
          admin: {
            step: 1,
            width: '50%',
            description: 'How many people they can bring, e.g. 1 for a plus one.',
            components: { Cell: '/components/admin/GuestCells#GuestPlusCell' },
          },
        },
        {
          name: 'arrived',
          label: 'Arrived',
          type: 'number',
          defaultValue: 0,
          min: 0,
          validate: validateArrived,
          admin: {
            step: 1,
            width: '50%',
            description: 'People from this entry who are in, counting the guest. The door fills this in; change it to fix a mistake.',
            components: { Cell: '/components/admin/GuestCells#GuestArrivedCell' },
          },
        },
      ],
    },
    {
      name: 'note',
      type: 'text',
      maxLength: 200,
      admin: {
        description: 'Shown to door staff, e.g. "with DJ Nova" or "photographer".',
        components: { Cell: '/components/admin/GuestCells#GuestNoteCell' },
      },
    },
    { name: 'checkedInAt', label: 'Last checked in', type: 'date', admin: { readOnly: true, position: 'sidebar', date: { pickerAppearance: 'dayAndTime' } } },
    { name: 'checkedInBy', type: 'relationship', relationTo: 'users', admin: { readOnly: true, position: 'sidebar' } },
  ],
}
