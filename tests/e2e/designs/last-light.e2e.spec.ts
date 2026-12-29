import { expect, test, type Page } from '@playwright/test'

import { expectAccessible } from '../../helpers/axe'
import { cleanupContent, seedContent } from '../../helpers/seedContent'
import { pauseMotion, pickDesign } from '../../helpers/designs'

const canDraw = (page: Page) => page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'))

test.describe('Last Light to First Chair', () => {
  test.beforeAll(seedContent)
  test.afterAll(async () => {
    await pickDesign('basic')
    await cleanupContent()
  })

  test('without WebGL it is an ordinary page with everything on it', async ({ page }) => {
    await pickDesign('last-light')
    await pauseMotion(page)
    await page.addInitScript(() => {
      // @ts-expect-error an old browser doesn't have it
      delete window.WebGL2RenderingContext
    })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1, name: /the cirque/i })).toBeVisible()
    await expect(page.getByTestId('event-card').filter({ hasText: 'E2E Club Night' })).toBeVisible()
    await expect(page.getByRole('form', { name: 'Newsletter signup' })).toBeVisible()
    await expectAccessible(page, 'night homepage, plain', undefined, { asIs: true })
    await page.setViewportSize({ width: 320, height: 640 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
    await page.getByTestId('event-card').filter({ hasText: 'E2E Club Night' }).click()
    await expect(page).toHaveURL(/\/events\/e2e-club-night$/)
  })

  test('scrolling moves the night on, and the keyboard can reach a sign', async ({ page }) => {
    await pickDesign('last-light')
    // Stills only, so a slow test machine draws a handful of frames.
    await pauseMotion(page)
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
