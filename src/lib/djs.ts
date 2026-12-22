import type { Media } from '@/payload-types'
import { srcSetOf } from './images/sizes'

/** The music and social links a DJ profile can have, in the order they're shown. */
export const DJ_LINKS = [
  { key: 'instagram', label: 'Instagram' },
  { key: 'soundcloud', label: 'SoundCloud' },
  { key: 'spotify', label: 'Spotify' },
  { key: 'mixcloud', label: 'Mixcloud' },
  { key: 'residentAdvisor', label: 'Resident Advisor' },
  { key: 'website', label: 'Website' },
] as const

export type DJLinkKey = (typeof DJ_LINKS)[number]['key']
type Links = Partial<Record<DJLinkKey, string | null>> | null | undefined

/** The links a DJ has filled in, in display order, skipping blanks. */
export function djLinks(links: Links) {
  return DJ_LINKS.filter(({ key }) => links?.[key]?.trim()).map(({ key, label }) => ({
    key,
    label,
    url: links![key]!.trim(),
  }))
}

type Sortable = { name: string; resident?: boolean | null }

/** Residents first, then A to Z, ignoring case and a leading "DJ ". */
export function sortDJs<T extends Sortable>(djs: T[]): T[] {
  const key = (n: string) => n.replace(/^dj\s+/i, '').toLocaleLowerCase('en')
  return [...djs].sort(
    (a, b) => Number(!!b.resident) - Number(!!a.resident) || key(a.name).localeCompare(key(b.name), 'en'),
  )
}

/** Keeps only populated DJ documents from a relationship field (drops bare ids and nulls). */
export function populated<T extends object>(value: (number | T | null | undefined)[] | null | undefined): T[] {
  return (value ?? []).filter((v): v is T => typeof v === 'object' && v !== null)
}

type EventRef = { title: string; slug?: string | null }
type MediaLike = { id: number; url?: string | null; alt?: string | null; width?: number | null; height?: number | null; sizes?: Media['sizes'] }
type GalleryLike = { image: number | MediaLike; caption?: string | null; event?: number | EventRef | null }
type EventLike = EventRef & { image?: number | MediaLike | null }

export type DJPhoto = {
  id: number
  url: string
  srcSet?: string
  alt: string
  width: number | null
  height: number | null
  caption: string | null
  event: { title: string; slug: string } | null
}

const idOf = (v: number | { id: number } | null | undefined) => (typeof v === 'object' && v ? v.id : v)

/**
 * Joins a DJ's tagged photos with where they were used: the gallery entry's caption and event,
 * or else the event that uses the photo as its main image. Photos without a URL are dropped.
 */
export function photoContexts(media: MediaLike[], gallery: GalleryLike[], events: EventLike[]): DJPhoto[] {
  return media.flatMap((m) => {
    if (!m.url) return []
    const g = gallery.find((x) => idOf(x.image) === m.id)
    const fromGallery = g && typeof g.event === 'object' && g.event ? g.event : null
    const fromEvent = events.find((e) => idOf(e.image as number | MediaLike) === m.id) ?? null
    const ev = fromGallery ?? fromEvent
    return [
      {
        id: m.id,
        url: m.url,
        srcSet: srcSetOf(m),
        alt: m.alt || g?.caption || '',
        width: m.width ?? null,
        height: m.height ?? null,
        caption: g?.caption || null,
        event: ev?.slug ? { title: ev.title, slug: ev.slug } : null,
      },
    ]
  })
}

/** Reads a ?photos=N page number from the URL, falling back to page 1 for anything odd. */
export function parsePage(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value
  const n = Number(raw)
  return Number.isInteger(n) && n >= 1 ? Math.min(n, 10_000) : 1
}
