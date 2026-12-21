import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { GalleryCard } from '@/components/GalleryCard'
import { GalleryPhotos } from '@/components/GalleryPhotos'
import type { Event, Gallery, Media } from '@/payload-types'

vi.mock('next/image', () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: (props: Record<string, unknown>) => <img src={props.src as string} alt={props.alt as string} />,
}))

const media = (id: number, alt = ''): Media => ({ id, url: `/m${id}.jpg`, alt, updatedAt: '', createdAt: '' }) as Media
const event = {
  id: 3,
  title: 'Big Top NYE',
  slug: 'big-top-nye',
  date: '2026-01-01T05:00:00.000Z',
  category: 'festival',
  _status: 'published',
  updatedAt: '',
  createdAt: '',
} as Event
const gallery = (over: Partial<Gallery> = {}): Gallery =>
  ({
    id: 1,
    title: 'Old title',
    event,
    photos: [{ image: media(1, 'Crowd') }, { image: media(2) }],
    updatedAt: '',
    createdAt: '',
    ...over,
  }) as Gallery

describe('GalleryCard', () => {
  it("links to its event's photos and shows the event title and photo count", () => {
    render(<GalleryCard gallery={gallery()} />)
    expect(screen.getByRole('link').getAttribute('href')).toBe('/events/big-top-nye#gallery')
    expect(screen.getByRole('heading', { name: 'Big Top NYE' })).toBeTruthy()
    expect(screen.getByText(/2 photos/)).toBeTruthy()
    expect(screen.getByRole('img').getAttribute('src')).toBe('/m1.jpg')
    // NYE in Whistler, printed postcard-style.
    expect(screen.getByText('WED 31 DEC 2025')).toBeTruthy()
  })

  it('is not a link when the gallery has no visible event', () => {
    render(<GalleryCard gallery={gallery({ event: null, photos: [{ image: media(1) }] })} />)
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Old title' })).toBeTruthy()
    expect(screen.getByText(/1 photo$/)).toBeTruthy()
  })
})

describe('GalleryPhotos', () => {
  it('shows each photo with its caption, falling back to a numbered alt text', () => {
    render(<GalleryPhotos title="Big Top NYE" photos={[{ image: media(1, 'Crowd'), caption: 'Peak time' }, { image: media(2) }, { image: 7 }]} />)
    const imgs = screen.getAllByRole('img')
    expect(imgs.map((i) => i.getAttribute('alt'))).toEqual(['Crowd', 'Big Top NYE photo 2'])
    expect(screen.getByText('Peak time')).toBeTruthy()
  })
})
