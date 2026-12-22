import { expect, test, type Page } from '@playwright/test'
import { getPayload } from 'payload'
import sharp from 'sharp'

import config from '../../src/payload.config.js'
import { expectAccessible } from '../helpers/axe'
import { login } from '../helpers/login'
import { switchFeatures } from '../helpers/seedTickets'
import { cleanupTestUser, seedTestUser, testUser } from '../helpers/seedUser'

/** Drops in many photos through the real page, on the Workers runtime. */
test.describe('Adding many photos at once', () => {
  const title = `E2E Bulk Night ${Date.now()}`
  let page: Page
  let galleryId: number

  const clean = async () => {
    const payload = await getPayload({ config })
    await payload.delete({ collection: 'galleries', where: { title: { like: 'E2E Bulk' } } })
    await payload.delete({ collection: 'media', where: { alt: { like: 'E2E Bulk' } } })
  }
  const pictures = (names: string[]) =>
    Promise.all(
      names.map(async (name, i) => ({
        name,
        mimeType: 'image/jpeg',
        buffer: await sharp({ create: { width: 1200, height: 800, channels: 3, background: { r: 40 * i, g: 60, b: 120 } } }).jpeg().toBuffer(),
      })),
    )

  test.beforeAll(async ({ browser }) => {
    await clean()
    await seedTestUser()
    await switchFeatures([])
    const payload = await getPayload({ config })
    galleryId = (await payload.create({ collection: 'galleries', data: { title } })).id
    page = await (await browser.newContext()).newPage()
    await login({ page, user: testUser })
  })

  test.afterAll(async () => {
    await switchFeatures([])
    await clean()
    await cleanupTestUser()
  })

  test('is nowhere to be found while the feature is off', async () => {
    await page.goto('/admin/collections/media')
    await expect(page.getByRole('heading', { name: 'Photos & files' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Add lots of photos' })).toHaveCount(0)
    await page.goto('/admin/upload-photos')
    await expect(page.getByRole('heading', { name: 'Add photos' })).toHaveCount(0)
    const res = await page.request.post('/api/admin/gallery-photos', { data: { gallery: galleryId, photos: [1] } })
    expect(res.status()).toBe(404)
  })

  test('puts a batch of photos into a gallery, and on the website', async () => {
    await switchFeatures(['bulkPhotoUpload', 'shrinkPhotos'])
    await page.goto('/admin/collections/media')
    await expect(page.getByRole('link', { name: 'Add lots of photos' })).toHaveAttribute('href', '/admin/upload-photos')
    await expect(page.getByRole('button', { name: 'Bulk Upload' })).toBeHidden()
    await page.goto(`/admin/collections/galleries/${galleryId}`)
    await page.getByRole('link', { name: 'Add lots of photos' }).click()
    await page.waitForURL(`**/admin/upload-photos?gallery=${galleryId}`)

    // Two cameras, one file name. Different sizes, so they count as different photos.
    const files = await pictures(['IMG_0001.jpg', 'IMG_0002.jpg', 'IMG_0003.jpg', 'IMG_0004.jpg', 'IMG_0005.jpg'])
    const twin = { ...files[4], name: 'IMG_0001.jpg', buffer: Buffer.concat([files[4].buffer, Buffer.alloc(9)]) }
    await page.getByLabel(/Choose photos/).setInputFiles([...files, twin, { name: 'IMG_9.heic', mimeType: 'image/heic', buffer: Buffer.from('x') }])
    await expect(page.getByText(/IMG_9\.heic: iPhone HEIC/)).toBeVisible()
    await expect(page.getByRole('list', { name: 'Photos to add' }).getByRole('listitem')).toHaveCount(6)
    await expectAccessible(page, 'Add photos', '.cirque-wizard-page')

    await page.getByRole('button', { name: 'Upload 6 photos' }).click()
    await expect(page.getByText(`6 photos added to ${title}.`)).toBeVisible({ timeout: 45_000 })

    const { photos } = await (await page.request.get(`/api/galleries/${galleryId}?depth=1`)).json()
    expect(photos.map((p: { image: { alt: string } }) => p.image.alt)).toEqual(Array(6).fill(title))
    const saved = photos.map((p: { image: { filename: string } }) => p.image.filename)
    expect(new Set(saved).size).toBe(6)
    expect(saved.every((f: string) => f.endsWith('.webp'))).toBe(true)

    await page.goto('/gallery')
    await expect(page.getByText(title).first()).toBeVisible()
  })

  test('fits a phone', async () => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/admin/upload-photos')
    await page.getByLabel(/Choose photos/).setInputFiles(await pictures(['a.jpg', 'b.jpg']))
    await expect(page.getByRole('button', { name: 'Upload 2 photos' })).toBeInViewport()
    const preview = page.locator('.cirque-photo-grid img').first()
    await preview.scrollIntoViewIfNeeded()
    await expect.poll(() => preview.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
  })
})
