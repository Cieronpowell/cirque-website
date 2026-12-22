import type { Access, PayloadRequest } from 'payload'

import { isFeatureOn } from '../featureFlags'
import { isAdminUser } from '../ticketing/access'

/**
 * Contacts hold private phone numbers and emails: admins only, never door staff or the public, and
 * nobody at all while the feature is switched off.
 */
export async function canUseContacts(req: Pick<PayloadRequest, 'user' | 'payload' | 'context'>): Promise<boolean> {
  if (!isAdminUser(req.user)) return false
  // Every admin page asks this several times, so look the switch up once per request.
  const context = (req.context ??= {}) as { contactsOn?: Promise<boolean> }
  return (context.contactsOn ??= isFeatureOn(req.payload, 'contacts'))
}

export const contactsAccess: Access = ({ req }) => canUseContacts(req)
