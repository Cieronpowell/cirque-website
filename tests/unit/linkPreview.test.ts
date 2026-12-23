import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { eventPreviewText, pagePreview, previewImage, sitePreview } from '@/lib/linkPreview'
import type { Media } from '@/payload-types'

const copy = (name: string, width: number, mimeType = 'image/webp') => ({
  url: `/api/media/file/${name}`,
  width,
  height: width * 1.25,
  mimeType,
})
const photo = (over: Partial<Media> = {}) =>
  ({ id: 1, alt: 'Poster', updatedAt: '', createdAt: '', ...copy('full.webp', 2560), ...over }) as Media

beforeEach(() => vi.stubEnv('SITE_URL', 'https://cirque.test/'))
afterEach(() => vi.unstubAllEnvs())

describe('previewImage', () => {
  it('picks the smallest copy that is still wide enough, with a full address', () => {
    const sizes = { small: copy('480.webp', 480), medium: copy('960.webp', 960), large: copy('1600.webp', 1600) }
    expect(previewImage(photo({ sizes }), 'Night')).toEqual({
      url: 'https://cirque.test/api/media/file/960.webp',
      alt: 'Poster',
      width: 960,
      height: 1200,
    })
  })

  it('uses the photo itself when it has no copies, or only smaller ones', () => {
    expect(previewImage(photo(), 'Night')?.url).toBe('https://cirque.test/api/media/file/full.webp')
    const small = photo({ ...copy('700.webp', 700), sizes: { small: copy('480.webp', 480) } })
    expect(previewImage(small, 'Night')?.width).toBe(700)
  })

  it('names the picture after the page when it has no description of its own', () => {
    expect(previewImage(photo({ alt: '' }), 'Night')?.alt).toBe('Night')
  })

  it('leaves out a size it does not know', () => {
    expect(previewImage(photo({ width: null, height: null }), 'Night')).toEqual({
      url: 'https://cirque.test/api/media/file/full.webp',
      alt: 'Poster',
    })
  })

  it('has nothing to show for a missing photo or a file the apps cannot open', () => {
    expect(previewImage(null, 'Night')).toBeNull()
    expect(previewImage(5, 'Night')).toBeNull()
    expect(previewImage(photo({ mimeType: 'image/svg+xml' }), 'Night')).toBeNull()
    expect(previewImage(photo({ mimeType: 'application/pdf' }), 'Night')).toBeNull()
  })
})

describe('eventPreviewText', () => {
  const event = { date: '2027-07-18T05:00:00.000Z', city: 'Whistler, BC' }

  it('says when (in Whistler time) and where, then the summary', () => {
    const [first, second] = eventPreviewText({ ...event, summary: 'House all night. ' }).split('\n')
    expect(first).toMatch(/^Saturday, July 17, 2027.* 10:00.* · Whistler, BC$/)
    expect(second).toBe('House all night.')
  })

  it('manages without a summary or a place', () => {
    expect(eventPreviewText({ ...event, city: null })).not.toMatch(/·|\n/)
  })
})

describe('previews', () => {
  const sign = { url: 'https://cirque.test/link-preview.jpg', alt: 'The Cirque, Whistler, BC', width: 1200, height: 630 }

  it('shows the sign on pages without a photo', () => {
    expect(sitePreview().openGraph).toMatchObject({ siteName: 'The Cirque Whistler', images: [sign] })
    expect(pagePreview({ title: 'Night', path: '/events/night', image: null }).openGraph).toMatchObject({
      siteName: 'The Cirque Whistler',
      title: 'Night',
      url: 'https://cirque.test/events/night',
      images: [sign],
    })
  })

  it('shows the photo on pages that have one', () => {
    const { openGraph } = pagePreview({ title: 'Night', path: '/events/night', image: photo() })
    expect(openGraph?.images).toMatchObject([{ url: 'https://cirque.test/api/media/file/full.webp' }])
  })
})
