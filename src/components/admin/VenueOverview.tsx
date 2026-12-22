import type { DocumentViewServerProps } from 'payload'
import { Gutter } from '@payloadcms/ui'

import { loadContactsFor } from '@/lib/admin/contacts'
import { loadVenueOverview } from '@/lib/admin/venueOverview'
import { VenueOverviewBody } from './VenueOverviewBody'

/** The venue's Overview tab: the Cirque's nights there, how they did and the team's notes. */
export async function VenueOverview({ doc, initPageResult }: DocumentViewServerProps) {
  const { req } = initPageResult
  const [data, contacts] = doc?.id
    ? await Promise.all([loadVenueOverview(req.payload, doc.id), loadContactsFor(req, 'venues', Number(doc.id))])
    : [null, null]
  return (
    <Gutter>
      {data ? <VenueOverviewBody data={data} contacts={contacts} /> : <p className="cirque-muted">Save the venue first, then its overview appears here.</p>}
    </Gutter>
  )
}
