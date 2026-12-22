import type { CollectionBeforeChangeHook, CollectionBeforeOperationHook, PayloadRequest, Plugin, UploadConfig } from 'payload'

import { baseName, canShrink, IMAGE_SIZES, MAX_EDGE, QUALITY } from './sizes'

type Options = {
  collection: string
  /** Cloudflare Images. Undefined (e.g. not set up) means photos are stored exactly as uploaded. */
  images: ImagesBinding | undefined
  enabled: (req: PayloadRequest) => boolean | Promise<boolean>
}

type Handler = NonNullable<UploadConfig['handlers']>[number]

/** Hands the file over in pieces without copying it, because a Worker has only 128 MB of memory. */
function streamOf(data: Uint8Array) {
  const step = 256 * 1024
  let at = 0
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (at >= data.length) return controller.close()
      controller.enqueue(data.slice(at, at + step))
      at += step
    },
  })
}

async function toWebp(images: ImagesBinding, data: Uint8Array, limit: { width: number; height?: number }) {
  const result = await images
    .input(streamOf(data))
    .transform({ ...limit, fit: 'scale-down' })
    .output({ format: 'image/webp', quality: QUALITY })
  return Buffer.from(await new Response(result.image()).arrayBuffer())
}

/**
 * Camera details (EXIF or XMP), which can say where a photo was taken, as JPEG, HEIC, PNG and WebP files mark them.
 * A mark can also turn up by chance in the picture data. That's harmless: the photo is just re-encoded.
 */
const METADATA_MARKS = ['Exif\0\0', 'eXIf', 'EXIF', 'ns.adobe.com/xap']
export const hasMetadata = (data: Buffer) => METADATA_MARKS.some((mark) => data.includes(mark))

/**
 * Lets browsers keep a photo for a day instead of asking again on every page. Only for photos
 * this plugin has processed, and never for team-only files.
 */
export const cachePhotos: Handler = (_req, { doc, headers }) => {
  const media = doc as { private?: boolean | null; sizes?: Record<string, { filename?: string | null } | null> } | undefined
  if (!media || media.private || !headers) return
  if (Object.values(media.sizes ?? {}).some((s) => s?.filename)) {
    headers.set('Cache-Control', 'public, max-age=86400')
  }
}

/**
 * Shrinks photos as they are uploaded: the stored file becomes a WebP of at most MAX_EDGE pixels
 * (the original is not kept), plus the smaller copies in IMAGE_SIZES. Location data goes too.
 * If anything fails the photo is stored as it was uploaded, so an upload never breaks because of this.
 *
 * Must come before the R2 plugin, which saves whatever these hooks leave on the request.
 */
export const shrinkPhotos =
  ({ collection, images, enabled }: Options): Plugin =>
  (config) => {
    /** Swaps the uploaded file for the shrunk one, before Payload works out its name and dimensions. */
    const shrinkOriginal: CollectionBeforeOperationHook = async ({ operation, req }) => {
      if (!['create', 'update', 'updateByID'].includes(operation)) return
      const file = req.file
      if (!images || !file || !canShrink(file) || !(await enabled(req))) return
      try {
        const data = await toWebp(images, file.data, { width: MAX_EDGE, height: MAX_EDGE })
        // Browsers keep photos for a day (cachePhotos), so a name must never be used for a second photo.
        const name = `${baseName(file.name)}-${crypto.randomUUID().slice(0, 8)}`
        if (data.length >= file.data.length && !hasMetadata(file.data)) {
          // Already small and well compressed: re-encoding would only make it worse.
          req.file = { ...file, name: file.name.replace(baseName(file.name), name) }
        } else {
          req.file = { ...file, data, size: data.length, mimetype: 'image/webp', name: `${name}.webp` }
        }
      } catch (err) {
        req.payload.logger.warn({ err, file: file.name }, 'Could not shrink this photo; keeping it as uploaded')
      }
    }

    /** Makes the smaller copies, once the stored file's final name is known. */
    const addSizes: CollectionBeforeChangeHook = async ({ data, req }) => {
      const file = req.file
      if (!file) return data
      // A replaced photo must not keep pointing at the old photo's copies.
      const sizes: Record<string, object> = Object.fromEntries(
        IMAGE_SIZES.map(({ name }) => [name, { filename: null, url: null, mimeType: null, filesize: null, width: null, height: null }]),
      )
      const files: Record<string, Buffer> = {}
      if (images && data.filename && data.width && data.height && canShrink(file) && (await enabled(req))) {
        try {
          // Made from the stored file (the shrunk one, unless it was small already), and one at a time, to save memory. Shrinking
          // further hides any loss from compressing twice.
          for (const { name, width } of IMAGE_SIZES) {
            if (width >= data.width) continue
            const copy = await toWebp(images, file.data, { width })
            const height = Math.round((data.height * width) / data.width)
            files[name] = copy
            sizes[name] = {
              filename: `${baseName(data.filename)}-${width}x${height}.webp`,
              mimeType: 'image/webp',
              filesize: copy.length,
              width,
              height,
            }
          }
        } catch (err) {
          req.payload.logger.warn({ err, file: file.name }, 'Could not make every smaller copy of this photo')
        }
      }
      req.payloadUploadSizes = files
      return { ...data, sizes }
    }

    return {
      ...config,
      collections: config.collections?.map((c) => {
        if (c.slug !== collection) return c
        const upload = typeof c.upload === 'object' ? c.upload : {}
        return {
          ...c,
          upload: {
            ...upload,
            // Adds the fields and access rules for the copies. Payload can't make them itself without
            // sharp, which doesn't run on Workers, so it logs a warning about sharp at startup.
            imageSizes: IMAGE_SIZES.map((s) => ({ ...s })),
            // Cropping and focal points need sharp too.
            crop: false,
            focalPoint: false,
            handlers: [...(upload.handlers ?? []), cachePhotos],
          },
          hooks: {
            ...c.hooks,
            beforeOperation: [...(c.hooks?.beforeOperation ?? []), shrinkOriginal],
            beforeChange: [...(c.hooks?.beforeChange ?? []), addSizes],
          },
        }
      }),
    }
  }
