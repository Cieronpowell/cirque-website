import { expect, test, type Page } from '@playwright/test'

import { expectAccessible } from '../helpers/axe'
import { cleanupContent, e2eEvents, seedContent } from '../helpers/seedContent'
import { switchFeatures } from '../helpers/seedTickets'

const room = (page: Page) => page.getByTestId('house-lights')
/** Test machines have no graphics chip, so ask for the 3D room by name. */
const force3D = (page: Page) => page.addInitScript(() => localStorage.setItem('cirque-world', 'force'))

test.describe('3D big top', () => {
  test.beforeAll(async () => {
    await seedContent()
  })
  test.afterAll(async () => {
    await switchFeatures([])
    await cleanupContent()
  })

  test('is nowhere to be seen while the feature is off', async ({ page }) => {
    await switchFeatures([])
    await page.goto('/')
    await expect(page.getByRole('region', { name: 'News from the Cirque' })).toBeVisible()
    await expect(room(page)).toHaveCount(0)
  })

  test.describe('switched on', () => {
    test.beforeAll(async () => switchFeatures(['houseLights']))

    test('without 3D, the page still says everything and passes the accessibility checks', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await page.goto('/')
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      for (const e of e2eEvents) await expect(page.getByRole('heading', { name: e.title })).toBeAttached()
      await expect(page.getByRole('form', { name: 'Newsletter signup' })).toBeAttached()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
      expect(await page.evaluate(() => document.documentElement.dataset.world)).toBeUndefined()
      await expectAccessible(page, 'big top home without 3D')
    })

    test('the next night is one tap from the curtain', async ({ page }) => {
      await page.goto('/')
      await page.getByRole('link', { name: /^Next:/ }).click()
      await expect(page).toHaveURL(/\/events\//)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    })

    test('draws the room, keeps it between pages and swaps the title for bulbs', async ({ page }) => {
      test.slow()
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      await force3D(page)
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.setViewportSize({ width: 390, height: 844 })
      await page.goto('/')
      await expect(page.locator('html')).toHaveAttribute('data-world', 'live', { timeout: 60_000 })
      await room(page).evaluate((el) => el.setAttribute('data-kept', ''))
      await page.locator('header').getByRole('link', { name: 'Tickets' }).click()
      await expect(page).toHaveURL('/events')
      await expect(page.locator('[data-kept]')).toHaveCount(1)
      const title = page.getByRole('heading', { level: 1, name: 'Events' })
      await expect(title).toBeAttached()
      expect((await title.boundingBox())!.width).toBeLessThanOrEqual(1)
      expect(errors).toEqual([])
    })
  })
})
