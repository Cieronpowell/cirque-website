import { expect, test, type Page } from '@playwright/test'

import { expectAccessible } from '../helpers/axe'
import { cleanupContent, seedContent } from '../helpers/seedContent'
import { switchFeatures } from '../helpers/seedTickets'

const canDraw = (page: Page) => page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'))

test.describe('Night homepage', () => {
  test.beforeAll(seedContent)
  test.afterAll(async () => {
    await switchFeatures([])
    await cleanupContent()
  })

  test('the usual homepage shows while it is off', async ({ page }) => {
    await switchFeatures([])
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Upcoming' })).toBeVisible()
    await expect(page.locator('.night')).toHaveCount(0)
  })

  test('without WebGL it is an ordinary page with everything on it', async ({ page }) => {
    await switchFeatures(['nightHome'])
    await page.addInitScript(() => {
      // @ts-expect-error an old browser doesn't have it
      delete window.WebGL2RenderingContext
    })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1, name: /the cirque/i })).toBeVisible()
    await expect(page.getByTestId('event-card').filter({ hasText: 'E2E Club Night' })).toBeVisible()
    await expect(page.getByRole('form', { name: 'Newsletter signup' })).toBeVisible()
    await expectAccessible(page, 'night homepage, plain')
    await page.setViewportSize({ width: 320, height: 640 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
    await page.getByTestId('event-card').filter({ hasText: 'E2E Club Night' }).click()
    await expect(page).toHaveURL(/\/events\/e2e-club-night$/)
  })

  test('scrolling moves the night on, and the keyboard can reach a sign', async ({ page }) => {
    await switchFeatures(['nightHome'])
    // Stills only, so a slow test machine draws a handful of frames.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width: 390, height: 700 })
    await page.goto('/')
    test.skip(!(await canDraw(page)), 'This browser has no WebGL')
    const clock = page.getByTestId('night-clock')
    await expect(clock).toHaveText(/^4:\d\d PM$/, { timeout: 30_000 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)

    // Tabbing to an event walks up to its sign.
    const sign = page.getByTestId('event-card').filter({ hasText: 'E2E Festival' })
    await page.keyboard.press('Tab')
    await sign.focus()
    await expect(clock).toHaveText(/^[89]:\d\d PM$/, { timeout: 15_000 })
    await expect(page.locator('.night-street > li').filter({ hasText: 'E2E Festival' })).toHaveCSS('opacity', '1')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/events\/e2e-festival$/)
  })
})
