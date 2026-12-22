import { expect, test, type Page } from '@playwright/test'

import { bigPhoto } from '../helpers/bigPhoto'
import { login } from '../helpers/login'
import { switchFeatures } from '../helpers/seedTickets'
import { cleanupTestUser, seedTestUser, testUser } from '../helpers/seedUser'

/** Uploads through the real site, so the shrinking runs in the Workers runtime. */
test.describe('Uploaded photos', () => {
  const name = `E2E Photo DJ ${Date.now()}`
  let admin: Page
  let photoSize = 0
  let media: { id: number; url: string; filename: string; mimeType: string; filesize: number }
  let dj: { id: number; slug: string }

  test.beforeAll(async ({ browser }) => {
    await seedTestUser()
    await switchFeatures(['shrinkPhotos'])
    admin = await (await browser.newContext()).newPage()
    await login({ page: admin, user: testUser })
    const buffer = await bigPhoto()
    photoSize = buffer.length
    const uploaded = await admin.request.post('/api/media', {
      multipart: { _payload: JSON.stringify({ alt: name }), file: { name: 'e2e-phone.jpg', mimeType: 'image/jpeg', buffer } },
    })
    expect(uploaded.status()).toBe(201)
    media = (await uploaded.json()).doc
    const created = await admin.request.post('/api/djs', { data: { name, photo: media.id, _status: 'published' } })
    expect(created.status()).toBe(201)
    dj = (await created.json()).doc
  })

  test.afterAll(async () => {
    if (dj) await admin.request.delete(`/api/djs/${dj.id}`)
    if (media) await admin.request.delete(`/api/media/${media.id}`)
    await switchFeatures([])
    await cleanupTestUser()
  })

  test('are stored as a smaller WebP', () => {
    expect(media.filename).toMatch(/^e2e-phone-[0-9a-f]{8}.*\.webp$/)
    expect(media.mimeType).toBe('image/webp')
    expect(media.filesize).toBeLessThan(photoSize / 3)
  })

  test('reach a phone as a small copy it can keep', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
    const page = await context.newPage()
    await page.goto(`/djs/${dj.slug}`)
    const img = page.getByRole('img', { name }).first()
    await img.scrollIntoViewIfNeeded()
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true)
    const shown = await img.evaluate((el: HTMLImageElement) => el.currentSrc)
    expect(shown).toMatch(/-(480x640|960x1280)\.webp$/)

    const res = await page.request.get(shown)
    expect(res.headers()['cache-control']).toBe('public, max-age=86400')
    expect(res.headers()['content-type']).toBe('image/webp')
    expect((await res.body()).length).toBeLessThan(photoSize / 10)
    await context.close()
  })
})
