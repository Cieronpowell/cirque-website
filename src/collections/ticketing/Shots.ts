import type { Access, CollectionConfig, Where } from 'payload'
import { GROUPS } from '../../lib/admin/groups'

import { isFeatureOn, whenFeatureOn } from '../../lib/featureFlags'
import { adminOnly, isAdminUser } from '../../lib/ticketing/access'
import { isTicketCode } from '../../lib/ticketing/codes'

const shotAdmins = whenFeatureOn('nightCamera', adminOnly)

/**
 * The team sees every photo. Everyone else can only open one file at a time, once it has developed:
 * the ones the team put on the site, and with a ticket's code, the ones taken on that ticket.
 */
export const readShots: Access = async ({ req, isReadingStaticFile }) => {
  if (!(await isFeatureOn(req.payload, 'nightCamera'))) return false
  if (isAdminUser(req.user)) return true
  if (!isReadingStaticFile) return false
  const code = req.query?.ticket
  const which: Where = isTicketCode(code) ? { 'ticket.code': { equals: code } } : { status: { equals: 'shared' } }
  return { and: [{ developsAt: { less_than_equal: new Date().toISOString() } }, which] }
}

export const Shots: CollectionConfig = {
  slug: 'shots',
  labels: { singular: 'Guest photo', plural: 'Guest photos' },
  admin: {
    group: GROUPS.events,
    defaultColumns: ['filename', 'status', 'event', 'createdAt'],
    description:
      'Photos fans took with the night camera. Tick the good ones, press Edit, and set them to On the site: they show on the event’s page once they have developed. The rest are deleted 30 days after that.',
  },
  // Photos only come from a fan's camera page.
  access: { read: readShots, create: () => false, update: shotAdmins, delete: shotAdmins },
  defaultSort: '-createdAt',
  timestamps: true,
  upload: { mimeTypes: ['image/jpeg'], crop: false, focalPoint: false, hideFileInputOnCreate: true, hideRemoveFile: true },
  fields: [
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'new',
      index: true,
      options: [
        { label: 'Not looked at', value: 'new' },
        { label: 'On the site', value: 'shared' },
        { label: 'Kept off the site', value: 'hidden' },
      ],
    },
    { name: 'event', type: 'relationship', relationTo: 'events', required: true, index: true, admin: { readOnly: true, disableBulkEdit: true } },
    { name: 'ticket', type: 'relationship', relationTo: 'tickets', required: true, index: true, admin: { readOnly: true, disableBulkEdit: true } },
    {
      name: 'developsAt',
      type: 'date',
      required: true,
      index: true,
      label: 'Fans can see it from',
      admin: { readOnly: true, disableBulkEdit: true, date: { pickerAppearance: 'dayAndTime' } },
    },
    { name: 'sendKey', type: 'text', required: true, unique: true, admin: { hidden: true, disableBulkEdit: true } },
  ],
}
