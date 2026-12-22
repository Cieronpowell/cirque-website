import type { Media } from '@/payload-types'
import { srcSetOf } from './images/sizes'

/** Returns the URL, alt text and smaller copies of an upload field, whether or not it was populated. */
export function mediaOf(value: number | Media | null | undefined) {
  if (!value || typeof value === 'number' || !value.url) return null
  return { url: value.url, alt: value.alt || '', width: value.width, height: value.height, srcSet: srcSetOf(value) }
}
