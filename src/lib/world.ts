import 'server-only'

import type { WorldData } from '@/components/world/engine/types'
import { cache } from 'react'
import { getGalleries, getHomepageEvents, getResidents } from './data'
import { galleryPhotos } from './galleries'
import { worldEvent } from './worldEvent'
import { mediaOf } from './media'

/** Nights hung as posters in the ring. */
const EVENTS = 5
const PHOTOS = 16

/** The nights on the home page's journey, in the order they're shown. */
export const getWorldEvents = cache(() => getHomepageEvents(EVENTS))

/** The events, residents and photos that dress the 3D room. */
export async function getWorldData(): Promise<WorldData> {
  const [events, residents, galleries] = await Promise.all([getWorldEvents(), getResidents(3), getGalleries()])
  // A few from each night, so the ball isn't sixteen shots of one party.
  const albums = galleries.map((g) => galleryPhotos(g.photos).map((p) => smallest(p.image)).filter((url) => url !== null))
  const photos: string[] = []
  for (let n = 0; photos.length < PHOTOS && albums.some((a) => a.length > n); n++) photos.push(...albums.flatMap((a) => a[n] ?? []))
  return {
    events: events.map(worldEvent),
    residents: residents.map((d) => ({ slug: d.slug ?? '', name: d.name, image: smallest(d.photo) })),
    photos: photos.slice(0, PHOTOS),
  }
}

/** The smallest copy of a photo: textures are at most a few hundred pixels wide. */
function smallest(value: Parameters<typeof mediaOf>[0]) {
  const m = mediaOf(value)
  return m && (m.srcSet?.split(', ')[0]?.split(' ')[0] || m.url)
}
