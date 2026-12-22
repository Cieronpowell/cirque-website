import type { Endpoint, Payload, PayloadRequest } from 'payload'

import { isFeatureOn } from '@/lib/featureFlags'
import { isAdminUser } from '@/lib/ticketing/access'
import { MAX_PHOTOS_PER_REQUEST, parsePhotoIds } from './photoUpload'

export const GALLERY_PHOTOS_PATH = '/admin/gallery-photos'

/** D1 refuses more than 100 values in one query. */
const ID_BATCH = 90

export type AddPhotosResult = { ok: true; added: number; total: number } | { ok: false; error: string }

/**
 * Adds photos to the end of a gallery, keeping what's there. Photos already in it are skipped, so
 * sending the same list again after a dropped connection is safe.
 */
export async function addPhotosToGallery(
  payload: Payload,
  { galleryId, photoIds }: { galleryId: number; photoIds: number[] },
  req?: PayloadRequest,
): Promise<AddPhotosResult> {
  const there = new Set<number>()
  for (let i = 0; i < photoIds.length; i += ID_BATCH) {
    const found = await payload.find({
      collection: 'media',
      where: { and: [{ id: { in: photoIds.slice(i, i + ID_BATCH) } }, { private: { not_equals: true } }] },
      pagination: false,
      depth: 0,
      select: { alt: true },
      req,
    })
    for (const m of found.docs) there.add(m.id)
  }

  // Read last, right before the save, so photos someone else has just added aren't written over.
  const { docs } = await payload.find({ collection: 'galleries', where: { id: { equals: galleryId } }, limit: 1, depth: 0, req })
  const gallery = docs[0]
  if (!gallery) return { ok: false, error: 'That gallery has been removed. Pick another one.' }
  const current = gallery.photos ?? []
  const already = new Set(current.map((p) => (typeof p.image === 'object' ? p.image?.id : p.image)))
  const fresh = photoIds.filter((id) => there.has(id) && !already.has(id))
  if (fresh.length) {
    await payload.update({
      collection: 'galleries',
      id: galleryId,
      data: { photos: [...current, ...fresh.map((image) => ({ image }))] },
      depth: 0,
      req,
    })
  }
  return { ok: true, added: fresh.length, total: current.length + fresh.length }
}

export const galleryPhotosEndpoints: Endpoint[] = [
  {
    path: GALLERY_PHOTOS_PATH,
    method: 'post',
    handler: async (req) => {
      if (!req.user) return Response.json({ error: 'Please log in.' }, { status: 401 })
      if (!isAdminUser(req.user)) return Response.json({ error: 'Admins only.' }, { status: 403 })
      if (!(await isFeatureOn(req.payload, 'bulkPhotoUpload'))) return Response.json({ error: 'Not found.' }, { status: 404 })
      const body = (await req.json?.().catch(() => null)) as { gallery?: unknown; photos?: unknown } | null
      const photoIds = parsePhotoIds(body?.photos)
      if (!Number.isInteger(body?.gallery) || !photoIds) {
        return Response.json({ error: `Pick a gallery and up to ${MAX_PHOTOS_PER_REQUEST} photos.` }, { status: 400 })
      }
      try {
        const res = await addPhotosToGallery(req.payload, { galleryId: body!.gallery as number, photoIds }, req)
        return Response.json(res, { status: res.ok ? 200 : 404 })
      } catch (err) {
        req.payload.logger.error({ err }, 'Adding photos to a gallery failed')
        return Response.json({ error: 'The photos could not be added to the gallery. Try again.' }, { status: 500 })
      }
    },
  },
]
