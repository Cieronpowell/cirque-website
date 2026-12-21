import type { DocumentViewServerProps } from 'payload'
import { Gutter } from '@payloadcms/ui'

import { loadEventOverview } from '@/lib/admin/eventOverview'
import { EventOverviewBody } from './EventOverviewBody'

/** The event's Overview tab: everything about one night on one screen, linked to the parts. */
export async function EventOverview({ doc, initPageResult }: DocumentViewServerProps) {
  const data = doc?.id ? await loadEventOverview(initPageResult.req.payload, doc.id) : null
  return (
    <Gutter>
      {data ? <EventOverviewBody data={data} /> : <p className="cirque-muted">Save the event first, then its overview appears here.</p>}
    </Gutter>
  )
}
