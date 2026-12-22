import type { CSSProperties } from 'react'

type Props = {
  src: string
  alt: string
  /** The photo's smaller copies (srcSetOf). The browser picks the best one for its screen. */
  srcSet?: string
  /** How wide the photo is shown, e.g. "(min-width: 768px) 33vw, 100vw". */
  sizes?: string
  /** For the main photo at the top of a page: loads right away instead of when scrolled to. */
  priority?: boolean
  className?: string
} & (
  | { /** Cover the parent, which must be positioned. */ fill: true; width?: never; height?: never }
  | { fill?: false; /** Needed so the page doesn't jump as the photo loads. */ width: number; height: number }
)

const cover: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%' }

/**
 * An uploaded photo. Used instead of next/image, whose resizing doesn't run on Workers: the smaller
 * copies are already made at upload (src/lib/images), so this only has to offer them to the browser.
 */
export function Photo({ src, alt, srcSet, sizes, fill, width, height, priority, className }: Props) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : undefined}
      decoding="async"
      width={width}
      height={height}
      sizes={srcSet ? sizes : undefined}
      srcSet={srcSet}
      src={src}
      className={className}
      style={fill ? cover : undefined}
    />
  )
}
