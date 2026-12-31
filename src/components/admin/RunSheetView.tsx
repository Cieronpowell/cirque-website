import type { DocumentViewServerProps } from 'payload'
import { Gutter } from '@payloadcms/ui'

import { RunSheet } from '@/components/plan/RunSheet'
import { isFeatureOn } from '@/lib/featureFlags'
import { loadRunSheet } from '@/lib/plan/store'
import { isAdminUser } from '@/lib/ticketing/access'
import { siteUrl } from '@/lib/ticketing/env'

/** The event's Run sheet tab. Payload doesn't check who opens a custom view, so this does. */
export async function RunSheetView({ doc, initPageResult }: DocumentViewServerProps) {
  const { payload, user } = initPageResult.req
  if (!isAdminUser(user) || !(await isFeatureOn(payload, 'runSheet'))) return <Gutter><p className="cirque-muted">The run sheet is switched off.</p></Gutter>
  const data = doc?.id ? await loadRunSheet(payload, doc.id) : null
  const guestsSee = await isFeatureOn(payload, 'tonight')
  return <Gutter>{data ? <RunSheet data={data} siteUrl={siteUrl()} guestsSee={guestsSee} /> : <p className="cirque-muted">Save the event first, then plan the night here.</p>}</Gutter>
}
