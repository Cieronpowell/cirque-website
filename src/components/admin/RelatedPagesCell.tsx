import type { DefaultServerCellComponentProps } from 'payload'

import { loadRelatedPages } from '@/lib/admin/contacts'
import { RelatedPages } from './RelatedPages'

/** The "Linked to" column of the contacts table. */
export async function RelatedPagesCell({ payload, rowData }: Pick<DefaultServerCellComponentProps, 'payload' | 'rowData'>) {
  const pages = await loadRelatedPages(payload, rowData ?? {})
  return pages.length ? <RelatedPages pages={pages} /> : <span className="cirque-muted">–</span>
}
