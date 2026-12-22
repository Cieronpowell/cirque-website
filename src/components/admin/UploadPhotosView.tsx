import type { AdminViewServerProps } from 'payload'
import { DefaultTemplate } from '@payloadcms/next/templates'
import { Gutter } from '@payloadcms/ui'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'

import { PHOTO_UPLOAD_PAGE } from '@/lib/admin/photoUpload'
import { loadPhotoUploadOptions } from '@/lib/admin/photoUploadOptions'
import { isFeatureOn } from '@/lib/featureFlags'
import { isAdminUser } from '@/lib/ticketing/access'
import { PhotoUploader } from './PhotoUploader'

/** /admin/upload-photos: add many photos in one go, optionally into a gallery (?gallery=ID). */
export async function UploadPhotosView({ initPageResult, params, searchParams }: AdminViewServerProps) {
  const { req, visibleEntities, permissions, locale } = initPageResult
  const asked = Number(Array.isArray(searchParams?.gallery) ? searchParams.gallery[0] : searchParams?.gallery)
  if (!req.user) {
    const back = asked > 0 ? `${PHOTO_UPLOAD_PAGE}?gallery=${asked}` : PHOTO_UPLOAD_PAGE
    redirect(`/admin/login?redirect=${encodeURIComponent(back)}`)
  }
  if (!isAdminUser(req.user)) redirect('/door')
  if (!(await isFeatureOn(req.payload, 'bulkPhotoUpload'))) notFound()
  const { galleries, djs } = await loadPhotoUploadOptions(req.payload)

  return (
    <DefaultTemplate
      i18n={req.i18n}
      locale={locale}
      params={params}
      payload={req.payload}
      permissions={permissions}
      searchParams={searchParams}
      user={req.user}
      visibleEntities={visibleEntities}
    >
      <Gutter>
        <main className="cirque-wizard-page">
          <Link href="/admin/collections/media" className="cirque-muted">
            Back to photos &amp; files
          </Link>
          <h1>Add photos</h1>
          <PhotoUploader galleries={galleries} djs={djs} initialGalleryId={galleries.some((g) => g.id === asked) ? asked : null} />
        </main>
      </Gutter>
    </DefaultTemplate>
  )
}
