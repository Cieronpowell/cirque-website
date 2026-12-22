import type { CollectionConfig } from 'payload'
import { GROUPS } from '../lib/admin/groups'

import { adminOnly, isAdminUser } from '../lib/ticketing/access'
import { siteUrl } from '../lib/ticketing/env'

export function resetPasswordEmail(token: string) {
  const link = `${siteUrl()}/admin/reset/${encodeURIComponent(token)}`
  return `<p>Someone asked to reset the password for your team login at the Cirque. To choose a new one, open this link within an hour:</p>
<p><a href="${link}">${link}</a></p>
<p>If it wasn't you, ignore this email and your password stays the same.</p>`
}

export const Users: CollectionConfig = {
  slug: 'users',
  labels: { singular: 'Team login', plural: 'Team logins' },
  admin: {
    group: GROUPS.people,
    useAsTitle: 'email',
    defaultColumns: ['email', 'role'],
    description: 'Admin logins. Door staff logins can only use the door scanner at /door.',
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
    update: ({ req }) => (isAdminUser(req.user) ? true : req.user ? { id: { equals: req.user.id } } : false),
    delete: adminOnly,
  },
  fields: [
    // Email added by default
    {
      name: 'role',
      type: 'select',
      defaultValue: 'admin',
      options: [
        { label: 'Admin (everything)', value: 'admin' },
        { label: 'Door staff (scanner only)', value: 'door' },
      ],
      access: { update: ({ req }) => isAdminUser(req.user) },
      admin: { position: 'sidebar' },
    },
  ],
}
