import type { DocumentViewServerProps } from 'payload'
import { Gutter } from '@payloadcms/ui'

import { loadContactsFor } from '@/lib/admin/contacts'
import { loadDjOverview } from '@/lib/admin/djOverview'
import { DjOverviewBody } from './DjOverviewBody'

/** The DJ's Overview tab: their nights with the Cirque, photos and links. */
export async function DjOverview({ doc, initPageResult }: DocumentViewServerProps) {
  const { req } = initPageResult
  const [data, contacts] = doc?.id
    ? await Promise.all([loadDjOverview(req.payload, doc.id), loadContactsFor(req, 'djs', Number(doc.id))])
    : [null, null]
  return (
    <Gutter>
      {data ? <DjOverviewBody data={data} contacts={contacts} /> : <p className="cirque-muted">Save the DJ first, then their overview appears here.</p>}
    </Gutter>
  )
}
