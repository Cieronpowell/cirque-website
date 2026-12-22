import { MAX_INPUT_BYTES } from '../images/sizes'

export const PHOTO_UPLOAD_PAGE = '/admin/upload-photos'

/** The Add photos page, with a gallery already picked when there is one. */
export const photoUploadHref = (galleryId?: number | string | null) =>
  galleryId ? `${PHOTO_UPLOAD_PAGE}?gallery=${galleryId}` : PHOTO_UPLOAD_PAGE

/**
 * Formats every browser can show. HEIC is left out on purpose: only Safari shows it, and an iPhone
 * asked for these formats hands over a JPEG instead.
 */
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif']

/** The most photos that can be added to a gallery in one request. */
export const MAX_PHOTOS_PER_REQUEST = 500

/** Why a file can't be uploaded, in plain words, or null when it can. */
export function photoProblem(file: { name: string; type: string; size: number }): string | null {
  if (/\.(heic|heif)$/i.test(file.name) || /^image\/hei[cf]/.test(file.type)) {
    return 'iPhone HEIC photos don’t show in most browsers. Export it as a JPEG first.'
  }
  if (!PHOTO_TYPES.includes(file.type)) return 'This isn’t a photo we can use. Use JPEG, PNG, WebP, AVIF or GIF.'
  if (file.size === 0) return 'This file is empty.'
  if (file.size > MAX_INPUT_BYTES) return 'This is over 20 MB. Export a smaller copy.'
  return null
}

/** The same file picked twice, as far as a browser can tell. */
export const fileKey = (f: { name: string; size: number; lastModified: number }) => `${f.name}|${f.size}|${f.lastModified}`

/**
 * A name nothing else in this batch has. Cameras start again at IMG_0001, and two uploads with one
 * name at the same moment would clash. The ending is ignored because photos may be saved as WebP.
 */
export function uniqueName(name: string, taken: Set<string>): string {
  const dot = name.lastIndexOf('.')
  const base = dot > 0 ? name.slice(0, dot) : name
  const ext = dot > 0 ? name.slice(dot) : ''
  let candidate = base
  for (let n = 2; taken.has(candidate.toLowerCase()); n++) candidate = `${base}-${n}`
  taken.add(candidate.toLowerCase())
  return candidate + ext
}

/** Runs a job for each item, a few at a time, in order. */
export async function runPool<T>(items: T[], size: number, job: (item: T) => Promise<void>) {
  const queue = [...items]
  const worker = async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) await job(item)
  }
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, worker))
}

/** Photo ids from a request, without repeats, or null when it isn't a list of ids. */
export function parsePhotoIds(value: unknown): number[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_PHOTOS_PER_REQUEST) return null
  if (!value.every((id) => Number.isInteger(id) && id > 0)) return null
  return [...new Set(value as number[])]
}
