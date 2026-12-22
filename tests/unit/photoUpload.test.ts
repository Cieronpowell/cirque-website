import { describe, expect, it } from 'vitest'

import {
  MAX_PHOTOS_PER_REQUEST,
  parsePhotoIds,
  photoProblem,
  photoUploadHref,
  runPool,
  uniqueName,
} from '@/lib/admin/photoUpload'

const file = (over = {}) => ({ name: 'a.jpg', type: 'image/jpeg', size: 1000, ...over })

describe('photoProblem', () => {
  it('accepts ordinary photos', () => {
    expect(photoProblem(file())).toBeNull()
    expect(photoProblem(file({ type: 'image/webp' }))).toBeNull()
  })

  it('says in plain words why a file is no good', () => {
    expect(photoProblem(file({ name: 'IMG_1.HEIC', type: '' }))).toMatch(/HEIC/)
    expect(photoProblem(file({ name: 'set.pdf', type: 'application/pdf' }))).toMatch(/isn’t a photo/)
    expect(photoProblem(file({ size: 0 }))).toMatch(/empty/)
    expect(photoProblem(file({ size: 21 * 1024 * 1024 }))).toMatch(/over 20 MB/)
  })
})

describe('uniqueName', () => {
  it('tells apart photos with the same name, whatever the ending or case', () => {
    const taken = new Set<string>()
    expect(['IMG_1.jpg', 'img_1.JPG', 'IMG_1.png', 'IMG_2.jpg'].map((n) => uniqueName(n, taken))).toEqual([
      'IMG_1.jpg',
      'img_1-2.JPG',
      'IMG_1-3.png',
      'IMG_2.jpg',
    ])
  })
})

describe('runPool', () => {
  it('does every job, never more than the limit at once', async () => {
    let now = 0
    let most = 0
    const seen: number[] = []
    await runPool([1, 2, 3, 4, 5], 2, async (n) => {
      most = Math.max(most, ++now)
      await new Promise((r) => setTimeout(r, 1))
      seen.push(n)
      now--
    })
    expect(seen.sort()).toEqual([1, 2, 3, 4, 5])
    expect(most).toBe(2)
  })
})

describe('parsePhotoIds', () => {
  it('takes a list of ids without repeats, and nothing else', () => {
    expect(parsePhotoIds([3, 1, 3])).toEqual([3, 1])
    for (const bad of [null, 'x', [], ['1'], [0], [1.5], Array(MAX_PHOTOS_PER_REQUEST + 1).fill(1)]) {
      expect(parsePhotoIds(bad)).toBeNull()
    }
  })
})

it('links to the page with or without a gallery', () => {
  expect(photoUploadHref()).toBe('/admin/upload-photos')
  expect(photoUploadHref(7)).toBe('/admin/upload-photos?gallery=7')
})
