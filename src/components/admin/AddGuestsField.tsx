import type { Payload } from 'payload'

import { isFeatureOn } from '@/lib/featureFlags'
import { AddGuests } from './AddGuests'

/** The add-guests box on an event, only while the guest list feature is on. */
export async function AddGuestsField({ payload }: { payload: Payload }) {
  return (await isFeatureOn(payload, 'guestList')) ? <AddGuests /> : null
}
