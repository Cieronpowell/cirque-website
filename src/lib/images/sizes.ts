/** The biggest copy of a photo we keep. Sharp on a large high-density screen; phone photos are about twice this. */
export const MAX_EDGE = 2560

/** WebP quality: no visible loss on photos at the sizes shown on the site. */
export const QUALITY = 80

/** Smaller copies made of every photo, so phones don't download the big one. Widths in pixels. */
export const IMAGE_SIZES = [
  { name: 'small', width: 480 },
  { name: 'medium', width: 960 },
  { name: 'large', width: 1600 },
] as const

/** Still-photo formats Cloudflare Images can read. GIFs, SVGs, PDFs and videos are left alone. */
const SHRINKABLE = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/heic', 'image/heif'])

/** Cloudflare Images refuses files over 20 MB. */
export const MAX_INPUT_BYTES = 20 * 1024 * 1024

/** An animated WebP says so in a flag near the start of the file. Shrinking one could freeze it. */
function isAnimatedWebp(data: Uint8Array) {
  const tag = (at: number) => String.fromCharCode(...data.subarray(at, at + 4))
  return tag(0) === 'RIFF' && tag(8) === 'WEBP' && tag(12) === 'VP8X' && (data[20] & 0x02) !== 0
}

export function canShrink(file: { mimetype: string; data: Uint8Array }) {
  return SHRINKABLE.has(file.mimetype) && file.data.length > 0 && file.data.length <= MAX_INPUT_BYTES && !isAnimatedWebp(file.data)
}

/** "crowd.JPG" → "crowd" */
export const baseName = (filename: string) => filename.replace(/\.[^.]+$/, '')

type SizeLike = { url?: string | null; width?: number | null } | null | undefined
type MediaLike = { url?: string | null; width?: number | null; sizes?: Record<string, SizeLike> | null }

/** The srcset for a photo, smallest first, or undefined when it has no smaller copies. */
export function srcSetOf(media: MediaLike): string | undefined {
  const smaller = Object.values(media.sizes ?? {}).filter((s) => s?.url && s.width)
  if (!smaller.length || !media.url || !media.width) return undefined
  return [...smaller, media]
    .sort((a, b) => a!.width! - b!.width!)
    .map((s) => `${s!.url} ${s!.width}w`)
    .join(', ')
}
