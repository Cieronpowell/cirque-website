import type { Payload } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import {
  createGalleriesForEndedEvents,
  galleryCover,
  galleryEntries,
  galleryEvent,
  galleryPhotos,
  publicGalleries,
} from '@/lib/galleries'
import type { Event, Gallery, Media } from '@/payload-types'

const media = (id: number, url: string | null = `/m${id}.jpg`): Media =>
  ({ id, url, alt: `Photo ${id}`, updatedAt: '', createdAt: '' }) as Media
const event = (id: number, date: string, status: 'published' | 'draft' = 'published'): Event =>
  ({ id, title: `Night ${id}`, slug: `night-${id}`, date, category: 'club-nights', _status: status, updatedAt: '', createdAt: '' }) as Event
const gallery = (over: Partial<Gallery>): Gallery =>
  ({ id: 1, title: 'G', updatedAt: '', createdAt: '2026-01-01T00:00:00.000Z', ...over }) as Gallery

describe('galleryPhotos', () => {
  it('keeps only photos whose image loaded with a URL', () => {
    const photos = [{ image: media(1) }, { image: 2 }, { image: media(3, null) }, { image: media(4), caption: 'Hi' }]
    expect(galleryPhotos(photos).map((p) => p.image.id)).toEqual([1, 4])
    expect(galleryPhotos(null)).toEqual([])
  })
})

describe('galleryCover', () => {
  it('uses the chosen cover, else the first photo, else nothing', () => {
    expect(galleryCover({ cover: media(9), photos: [{ image: media(1) }] })?.id).toBe(9)
    expect(galleryCover({ cover: 9, photos: [{ image: 2 }, { image: media(1) }] })?.id).toBe(1)
    expect(galleryCover({ cover: null, photos: [] })).toBeNull()
  })
})

describe('galleryEvent', () => {
  it('returns the event only when it is loaded and published', () => {
    expect(galleryEvent({ event: event(1, '2026-01-01') })?.id).toBe(1)
    expect(galleryEvent({ event: event(1, '2026-01-01', 'draft') })).toBeNull()
    expect(galleryEvent({ event: 1 })).toBeNull()
    expect(galleryEvent({ event: null })).toBeNull()
  })
})

describe('publicGalleries', () => {
  it('drops empty galleries and ones whose event is hidden, newest event first', () => {
    const photos = [{ image: media(1) }]
    const list = [
      gallery({ id: 1, event: event(1, '2026-03-01T00:00:00.000Z'), photos }),
      gallery({ id: 2, event: event(2, '2026-05-01T00:00:00.000Z'), photos }),
      gallery({ id: 3, event: event(3, '2026-06-01T00:00:00.000Z'), photos: [] }), // no photos yet
      gallery({ id: 4, event: event(4, '2026-07-01T00:00:00.000Z', 'draft'), photos }), // draft event
      gallery({ id: 5, event: 99, photos }), // event not readable
      gallery({ id: 6, event: null, photos, createdAt: '2026-04-01T00:00:00.000Z' }), // no event
    ]
    expect(publicGalleries(list).map((g) => g.id)).toEqual([2, 6, 1])
  })
})

describe('galleryEntries', () => {
  it('gives one entry per photo carrying the gallery event', () => {
    const ev = event(1, '2026-01-01')
    const out = galleryEntries([
      { event: ev, photos: [{ image: 5, caption: 'A' }, { image: media(6) }] },
      { event: null, photos: null },
    ])
    expect(out).toEqual([
      { image: 5, caption: 'A', event: ev },
      { image: media(6), caption: null, event: ev },
    ])
  })
})

describe('createGalleriesForEndedEvents', () => {
  it('keeps going when one gallery fails to create, and logs it', async () => {
    const events = [event(1, '2026-01-03'), event(2, '2026-01-02'), event(3, '2026-01-01')]
    const error = vi.fn()
    const create = vi.fn(async ({ data }: { data: { event: number } }) => {
      if (data.event === 1) throw new Error('UNIQUE constraint failed')
      return { id: 100 + data.event }
    })
    const payload = {
      find: vi.fn(async ({ collection }: { collection: string }) =>
        collection === 'events' ? { docs: events } : { docs: [{ id: 50, event: 3 }] },
      ),
      // The one that failed was made a moment ago by someone else, so there's nothing to report.
      count: vi.fn(async () => ({ totalDocs: 1 })),
      create,
      logger: { error },
    } as unknown as Payload
    expect(await createGalleriesForEndedEvents(payload, new Date('2026-02-01'))).toEqual([2])
    expect(create).toHaveBeenCalledTimes(2) // 3 already had one
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ event: 1 }), expect.any(String))
  })
})
