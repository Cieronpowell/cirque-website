import { expect, test, type Browser } from '@playwright/test'

import { DEFAULT_DESIGN, DESIGNS, type DesignKey } from '../../src/designs/list'
import { pickDesign } from '../helpers/designs'
import { cleanupContent, e2eDJs, e2eEvents, e2eVenues, seedContent } from '../helpers/seedContent'

/** Opens a page as a first-time visitor and adds up the scripts and styles it downloads. */
async function weigh(browser: Browser, path: string) {
  const context = await browser.newContext()
  const page = await context.newPage()
  const files: Promise<{ url: string; bytes: number }>[] = []
  page.on('response', (r) => {
    if (/\.(js|css)(\?|$)/.test(r.url())) files.push(r.body().then((b) => ({ url: decodeURIComponent(r.url()), bytes: b.length })))
  })
  await page.goto(path, { waitUntil: 'networkidle' })
  const loaded = await Promise.all(files)
  await context.close()
  return {
    kilobytes: Math.round(loaded.reduce((sum, f) => sum + f.bytes, 0) / 1000),
    admin: loaded.filter((f) => f.url.includes('/app/(payload)/')).map((f) => f.url),
  }
}

test.describe('What a page downloads', () => {
  test.beforeAll(async () => {
    await seedContent()
    await pickDesign(DEFAULT_DESIGN)
  })
  test.afterAll(async () => {
    await pickDesign(DEFAULT_DESIGN)
    await cleanupContent()
  })

  // Before compression. Pages are about 550 KB, and over 2,600 KB when the admin comes along.
  const MOST = 900

  test('no public page brings the admin with it', async ({ browser }) => {
    const [event, dj, venue] = [`/events/${e2eEvents[0].slug}`, `/djs/${e2eDJs[0].slug}`, `/venues/${e2eVenues[0].slug}`]
    for (const path of ['/', '/events', event, '/djs', dj, venue, '/about', '/gallery', '/merch', '/merch/cart', '/signup', '/no-such-page']) {
      const { kilobytes, admin } = await weigh(browser, path)
      expect.soft(admin, path).toEqual([])
      expect.soft(kilobytes, path).toBeLessThan(MOST)
      expect.soft(kilobytes, path).toBeGreaterThan(100)
    }
  })

  test('no homepage design brings the admin with it', async ({ browser }) => {
    for (const design of (Object.keys(DESIGNS) as DesignKey[]).filter((k) => k !== DEFAULT_DESIGN)) {
      await pickDesign(design)
      expect.soft((await weigh(browser, '/')).admin, design).toEqual([])
    }
  })
})
