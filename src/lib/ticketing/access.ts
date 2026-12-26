import type { Access } from 'payload'

type MaybeRole = { role?: string | null } | null | undefined

/**
 * Admins run the business. Fails closed: a missing or unknown role is not an admin.
 * Logins made before roles existed got 'admin' from the migration's column default.
 */
export const isAdminUser = (user: MaybeRole) => user?.role === 'admin' || isSuperAdmin(user)

/** The tier above admin: does everything an admin does, and also switches features on and off. */
export const isSuperAdmin = (user: MaybeRole) => user?.role === 'superadmin'

/** Door staff can only check tickets in. */
export const isDoorUser = (user: MaybeRole) => Boolean(user) && user?.role === 'door'

export const adminOnly: Access = ({ req }) => isAdminUser(req.user)

export const superAdminOnly: Access = ({ req }) => isSuperAdmin(req.user)

/** Drafts are for admins. Everyone else, door staff included, sees only what is published. */
export const publishedOnly: Access = ({ req }) => (isAdminUser(req.user) ? true : { _status: { equals: 'published' } })

