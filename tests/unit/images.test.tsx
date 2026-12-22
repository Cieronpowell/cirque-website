import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Photo } from '@/components/Photo'
import { cachePhotos, hasMetadata } from '@/lib/images/plugin'
import { baseName, canShrink, MAX_INPUT_BYTES, srcSetOf } from '@/lib/images/sizes'

const file = (mimetype: string, data = new Uint8Array(100)) => ({ mimetype, data })

/** The start of an extended WebP file, with or without the animation flag. */
function webp(animated: boolean) {
  const data = new Uint8Array(100)
  const put = (at: number, s: string) => data.set([...s].map((c) => c.charCodeAt(0)), at)
  put(0, 'RIFF')
  put(8, 'WEBPVP8X')
  data[20] = animated ? 0x12 : 0x10
  return data
}

describe('canShrink', () => {
  it('takes photos, including iPhone HEIC', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp', 'image/heic']) expect(canShrink(file(type))).toBe(true)
  })
  it('leaves other files alone', () => {
    for (const type of ['image/gif', 'image/svg+xml', 'application/pdf', 'video/mp4']) expect(canShrink(file(type))).toBe(false)
  })
  it('skips empty files and ones too big for Cloudflare Images', () => {
    expect(canShrink(file('image/jpeg', new Uint8Array(0)))).toBe(false)
    expect(canShrink(file('image/jpeg', new Uint8Array(MAX_INPUT_BYTES + 1)))).toBe(false)
  })
  it('does not freeze an animated WebP', () => {
    expect(canShrink(file('image/webp', webp(true)))).toBe(false)
    expect(canShrink(file('image/webp', webp(false)))).toBe(true)
  })
})

describe('baseName', () => {
  it('drops only the last extension', () => {
    expect(baseName('nye.2026.JPG')).toBe('nye.2026')
    expect(baseName('poster')).toBe('poster')
  })
})

describe('srcSetOf', () => {
  it('lists the copies smallest first, then the photo itself', () => {
    const sizes = { large: { url: '/l', width: 1600 }, small: { url: '/s', width: 480 }, medium: { url: null, width: null } }
    expect(srcSetOf({ url: '/full', width: 2560, sizes })).toBe('/s 480w, /l 1600w, /full 2560w')
  })
  it('is undefined for photos with no copies', () => {
    expect(srcSetOf({ url: '/full', width: 100 })).toBeUndefined()
    expect(srcSetOf({ url: '/full', width: 100, sizes: { small: { url: null, width: null } } })).toBeUndefined()
  })
})

describe('Photo', () => {
  it('offers the smaller copies and loads lazily', () => {
    render(<Photo src="/full" srcSet="/s 480w, /full 2560w" sizes="50vw" alt="Crowd" width={2560} height={1700} />)
    const img = screen.getByAltText('Crowd')
    expect(img.getAttribute('srcset')).toBe('/s 480w, /full 2560w')
    expect(img.getAttribute('sizes')).toBe('50vw')
    expect(img.getAttribute('loading')).toBe('lazy')
    expect(img.getAttribute('width')).toBe('2560')
  })
  it('works for photos uploaded before copies existed, and loads a priority photo right away', () => {
    render(<Photo src="/old.jpg" alt="Old" sizes="50vw" fill priority />)
    const img = screen.getByAltText('Old')
    expect(img.getAttribute('src')).toBe('/old.jpg')
    expect(img.hasAttribute('srcset')).toBe(false)
    expect(img.hasAttribute('sizes')).toBe(false)
    expect(img.getAttribute('loading')).toBe('eager')
    expect(img.style.position).toBe('absolute')
  })
})

describe('hasMetadata', () => {
  it('spots EXIF and XMP anywhere in the file', () => {
    const padding = 'x'.repeat(100_000)
    for (const mark of ['Exif\0\0', 'eXIf', 'EXIF', 'http://ns.adobe.com/xap/1.0/']) {
      expect(hasMetadata(Buffer.from(padding + mark + padding, 'latin1'))).toBe(true)
    }
    expect(hasMetadata(Buffer.from(padding))).toBe(false)
  })
})

describe('cachePhotos', () => {
  const cacheHeader = async (doc: unknown) => {
    const headers = new Headers()
    await cachePhotos({} as never, { doc, headers, params: { collection: 'media', filename: 'a.webp' } } as never)
    return headers.get('Cache-Control')
  }
  const sizes = { small: { filename: 'a-480x320.webp' } }
  it('lets browsers keep processed photos', async () => {
    expect(await cacheHeader({ sizes })).toBe('public, max-age=86400')
  })
  it('never for team-only files, admins (no document) or untouched files', async () => {
    expect(await cacheHeader({ sizes, private: true })).toBeNull()
    expect(await cacheHeader(undefined)).toBeNull()
    expect(await cacheHeader({ sizes: {} })).toBeNull()
  })
})
