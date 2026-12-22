import type { Payload } from 'payload'
import Link from 'next/link'

import { photoUploadHref } from '@/lib/admin/photoUpload'
import { isFeatureOn } from '@/lib/featureFlags'
import { isAdminUser } from '@/lib/ticketing/access'

type Props = { payload: Payload; user?: { role?: string | null } | null; id?: number | string }

/** Above the Photos & files list: the way in to adding many photos. */
export async function MediaBulkUploadLink({ payload, user }: Props) {
  if (!isAdminUser(user) || !(await isFeatureOn(payload, 'bulkPhotoUpload'))) return null
  return (
    <p className="cirque-bulk-link">
      <Link className="cirque-button" href={photoUploadHref()}>
        Add lots of photos
      </Link>
      <span className="cirque-muted">Drop in a whole night at once and put them straight into a gallery.</span>
    </p>
  )
}

/** Above a gallery's photos. A new gallery has to be saved before photos can go in it. */
export async function GalleryBulkUploadLink({ payload, user, id }: Props) {
  if (!isAdminUser(user) || !(await isFeatureOn(payload, 'bulkPhotoUpload'))) return null
  if (!id) return <p className="cirque-muted">Save the gallery, then you can add lots of photos at once.</p>
  return (
    <p className="cirque-bulk-link">
      <Link className="cirque-button" href={photoUploadHref(id)}>
        Add lots of photos
      </Link>
      <span className="cirque-muted">Save any changes here first.</span>
    </p>
  )
}
