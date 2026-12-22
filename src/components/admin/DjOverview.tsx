import type { DocumentViewServerProps } from 'payload'
import { Gutter } from '@payloadcms/ui'

import { loadDjOverview } from '@/lib/admin/djOverview'
import { DjOverviewBody } from './DjOverviewBody'

/** The DJ's Overview tab: their nights with the Cirque, photos and links. */
export async function DjOverview({ doc, initPageResult }: DocumentViewServerProps) {
  const data = doc?.id ? await loadDjOverview(initPageResult.req.payload, doc.id) : null
  return (
    <Gutter>
      {data ? <DjOverviewBody data={data} /> : <p className="cirque-muted">Save the DJ first, then their overview appears here.</p>}
    </Gutter>
  )
}
