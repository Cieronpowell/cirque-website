import type { Media } from '@/payload-types'

/** Returns the URL and alt text of an upload field, whether or not it was populated. */
export function mediaOf(value: number | Media | null | undefined) {
  if (!value || typeof value === 'number' || !value.url) return null
  return { url: value.url, alt: value.alt || '', width: value.width, height: value.height }
}
