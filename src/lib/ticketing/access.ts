import type { Access, PayloadRequest } from 'payload'

type MaybeRole = { role?: string | null } | null | undefined

/** Admins run the business. Logins made before roles existed count as admins. */
export const isAdminUser = (user: MaybeRole) => Boolean(user) && user?.role !== 'door'

/** Door staff can only check tickets in. */
export const isDoorUser = (user: MaybeRole) => Boolean(user) && user?.role === 'door'

export const adminOnly: Access = ({ req }) => isAdminUser(req.user)

/** Anyone logged in: admins and door staff. */
export const anyStaff = (req: Pick<PayloadRequest, 'user'>) => Boolean(req.user)

