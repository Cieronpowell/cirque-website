import type { UIFieldServerProps } from 'payload'

import { loadRelatedPages } from '@/lib/admin/contacts'
import { ContactActions } from './ContactActions'
import { RelatedPages } from './RelatedPages'

/** Top of a saved contact: call, email, and the pages it belongs to. */
export async function ContactSummary({ data, id, payload }: Pick<UIFieldServerProps, 'data' | 'id' | 'payload'>) {
  if (!id) return null
  const pages = await loadRelatedPages(payload, data ?? {})
  return (
    <div className="cirque-contact" data-testid="contact-summary">
      <ContactActions contact={data ?? {}} />
      {pages.length > 0 && <RelatedPages pages={pages} />}
    </div>
  )
}
