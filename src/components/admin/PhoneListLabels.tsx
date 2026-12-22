import type { SanitizedCollectionConfig } from 'payload'

import { phoneLabelCss } from '@/lib/admin/phoneLabels'

/** Column names for the cards a list turns into on phones. Added to every list (beforeListTable). */
export function PhoneListLabels({ collectionConfig }: { collectionConfig?: SanitizedCollectionConfig }) {
  if (!collectionConfig) return null
  return <style dangerouslySetInnerHTML={{ __html: phoneLabelCss(collectionConfig) }} />
}
