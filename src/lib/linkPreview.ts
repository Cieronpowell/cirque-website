import type { Metadata } from 'next'

import type { Event, Media } from '@/payload-types'
import { formatEventDateTime } from './format'
import { siteUrl } from './ticketing/env'
import { locationOf } from './venues'

/**
 * What a link to the site looks like when someone shares it in WhatsApp, Instagram, Messages and so on.
 * Behind the `linkPreviews` feature; see docs/link-previews.md.
 */

type Image = { url: string; alt: string; width?: number; height?: number }

/** Apple asks for at least 900 pixels. WhatsApp ignores pictures over 600 KB, so no bigger than needed. */
const MIN_WIDTH = 900

/** Formats the apps can show. Others (an SVG, HEIC or PDF upload) get the default picture instead. */
const SHOWABLE = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])

/** Drawn by scripts/linkPreview.mjs. */
const DEFAULT_IMAGE = { url: '/link-preview.jpg', alt: 'The Cirque, Whistler, BC', width: 1200, height: 630 }

/** The apps need full addresses, starting with https. */
const absolute = (path: string) => new URL(path, siteUrl()).href

const defaultImage = (): Image => ({ ...DEFAULT_IMAGE, url: absolute(DEFAULT_IMAGE.url) })

/**
 * The smallest copy of a photo that is still wide enough, or the widest there is. Null when none can be shown.
 * Load the page's document with `overrideAccess: false`, so a team-only file never gets here.
 */
export function previewImage(media: number | Media | null | undefined, fallbackAlt: string): Image | null {
  if (!media || typeof media === 'number') return null
  const copies = [media, ...Object.values(media.sizes ?? {})]
    .filter((c) => c?.url && SHOWABLE.has(c.mimeType ?? ''))
    .sort((a, b) => (a?.width ?? 0) - (b?.width ?? 0))
  const pick = copies.find((c) => (c?.width ?? 0) >= MIN_WIDTH) ?? copies.at(-1)
  if (!pick?.url) return null
  return {
    url: absolute(pick.url),
    alt: media.alt || fallbackAlt,
    ...(pick.width && pick.height ? { width: pick.width, height: pick.height } : {}),
  }
}

/** When and where, then the summary: what a friend needs to know before they tap. */
export function eventPreviewText(event: Pick<Event, 'date' | 'venue' | 'city' | 'summary'>) {
  const whenWhere = [formatEventDateTime(event.date), locationOf(event)].filter(Boolean).join(' · ')
  return [whenWhere, event.summary?.trim()].filter(Boolean).join('\n')
}

/** For every page: the site's name and picture. Each page's own title and description are used with it. */
export const sitePreview = (): Metadata => ({
  openGraph: { siteName: 'The Cirque Whistler', type: 'website', locale: 'en_CA', images: [defaultImage()] },
  twitter: { card: 'summary_large_image' },
})

type PagePreview = { title: string; description?: string; path: string; image: number | Media | null | undefined }

/** For a page about one thing: its own title, text and photo. Replaces everything in sitePreview's openGraph. */
export function pagePreview({ title, description, path, image }: PagePreview): Metadata {
  return {
    openGraph: {
      ...sitePreview().openGraph,
      title,
      description,
      url: absolute(path),
      images: [previewImage(image, title) ?? defaultImage()],
    },
  }
}
