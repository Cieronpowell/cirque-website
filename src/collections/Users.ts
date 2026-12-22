import { APIError, type Access, type CollectionBeforeChangeHook, type CollectionBeforeDeleteHook, type CollectionConfig, type PayloadRequest } from 'payload'
import { GROUPS } from '../lib/admin/groups'

import { adminOnly, isAdminUser, isSuperAdmin } from '../lib/ticketing/access'
import { siteUrl } from '../lib/ticketing/env'

export function resetPasswordEmail(token: string) {
  const link = `${siteUrl()}/admin/reset/${encodeURIComponent(token)}`
  return `<p>Someone asked to reset the password for your team login at the Cirque. To choose a new one, open this link within an hour:</p>
<p><a href="${link}">${link}</a></p>
<p>If it wasn't you, ignore this email and your password stays the same.</p>`
}

/**
 * Admins manage every login except super admins'. Otherwise an admin could change a super admin's
 * email or password, log in as them, and switch features.
 */
const manageLogins: Access = ({ req }) =>
  isSuperAdmin(req.user) ? true : isAdminUser(req.user) ? { role: { not_equals: 'superadmin' } } : false

/** Without a super admin nobody could switch features or make another one. */
async function keepOneSuperAdmin(req: PayloadRequest, id: number | string) {
  // Scripts and tests run without a logged-in person and may clear logins.
  if (!req.user) return
  const { totalDocs } = await req.payload.count({
    collection: 'users',
    where: { and: [{ role: { equals: 'superadmin' } }, { id: { not_equals: id } }] },
    req,
  })
  if (totalDocs === 0) {
    throw new APIError('This is the only super admin. Make someone else a super admin first.', 400, undefined, true)
  }
}

const superAdminRules: CollectionBeforeChangeHook = async ({ data, operation, originalDoc, req }) => {
  if (operation === 'create') {
    // Whoever sets up a new site runs it.
    if (data.role !== 'door' && (await req.payload.count({ collection: 'users', req })).totalDocs === 0) {
      data.role = 'superadmin'
    }
  } else if (isSuperAdmin(originalDoc) && data.role !== undefined && data.role !== 'superadmin') {
    await keepOneSuperAdmin(req, originalDoc.id)
  }
  return data
}

const protectLastSuperAdmin: CollectionBeforeDeleteHook = async ({ id, req }) => {
  if (!req.user) return
  const doc = await req.payload.findByID({ collection: 'users', id, depth: 0, disableErrors: true, req })
  if (isSuperAdmin(doc)) await keepOneSuperAdmin(req, id)
}

export const Users: CollectionConfig = {
  slug: 'users',
  labels: { singular: 'Team login', plural: 'Team logins' },
  admin: {
    group: GROUPS.people,
    useAsTitle: 'email',
    defaultColumns: ['email', 'role'],
    description: 'Admin logins. Super admins can also switch features on and off. Door staff logins can only use the door scanner at /door.',
  },
  auth: {
    // Send the login cookie over HTTPS only (local development and CI run on plain http).
    cookies: { sameSite: 'Lax', secure: siteUrl().startsWith('https://') },
    // Payload's own email leaves the site address off the link unless `serverURL` is set, and that
    // setting also blocks logins from browsers that send no Origin header, so build the link here.
    forgotPassword: {
      generateEmailSubject: () => 'Reset your password for the Cirque',
      generateEmailHTML: (args) => resetPasswordEmail(args?.token ?? ''),
    },
  },
  access: {
    // Door staff can't open the admin panel at all.
    admin: ({ req }) => isAdminUser(req.user),
    create: adminOnly,
    read: ({ req }) => (isAdminUser(req.user) ? true : req.user ? { id: { equals: req.user.id } } : false),
    update: (args) =>
      isAdminUser(args.req.user) ? manageLogins(args) : args.req.user ? { id: { equals: args.req.user.id } } : false,
    delete: manageLogins,
  },
  hooks: { beforeChange: [superAdminRules], beforeDelete: [protectLastSuperAdmin] },
  fields: [
    // Email added by default
    {
      name: 'role',
      type: 'select',
      defaultValue: 'admin',
      options: [
        { label: 'Super admin (everything, plus switching features on and off)', value: 'superadmin' },
        { label: 'Admin (runs the site)', value: 'admin' },
        { label: 'Door staff (scanner only)', value: 'door' },
      ],
      // Payload checks this on the server too, so only a super admin can make a super admin.
      filterOptions: ({ options, req }) =>
        !req.user || isSuperAdmin(req.user)
          ? options
          : options.filter((o) => (typeof o === 'string' ? o : o.value) !== 'superadmin'),
      access: { update: ({ req }) => isAdminUser(req.user) },
      admin: { position: 'sidebar' },
    },
  ],
}
