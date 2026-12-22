import type { DocumentViewServerProps } from 'payload'
import { Gutter } from '@payloadcms/ui'

import { loadVenueOverview } from '@/lib/admin/venueOverview'
import { VenueOverviewBody } from './VenueOverviewBody'

/** The venue's Overview tab: the Cirque's nights there, how they did and the team's notes. */
export async function VenueOverview({ doc, initPageResult }: DocumentViewServerProps) {
  const data = doc?.id ? await loadVenueOverview(initPageResult.req.payload, doc.id) : null
  return (
    <Gutter>
      {data ? <VenueOverviewBody data={data} /> : <p className="cirque-muted">Save the venue first, then its overview appears here.</p>}
    </Gutter>
  )
}
