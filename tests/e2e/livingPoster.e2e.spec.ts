import { expect, test } from '@playwright/test'

import { expectAccessible } from '../helpers/axe'
import { cleanupContent, e2eEvents, seedContent } from '../helpers/seedContent'
import { switchFeatures } from '../helpers/seedTickets'

// Phones first, like the fans. The software graphics in CI are slow, so allow for it.
test.use({ viewport: { width: 390, height: 780 }, hasTouch: true })
test.describe.configure({ timeout: 120_000 })

test.describe('burning poster homepage', () => {
  test.beforeAll(async () => {
    await seedContent()
    await switchFeatures(['livingPoster'])
  })
  test.afterAll(async () => {
    await switchFeatures([])
    await cleanupContent()
  })

  test('scrolling burns through to the next night, and its link follows', async ({ page }) => {
    await page.goto('/')
    const stage = page.getByTestId('burn-stage')
    await expect(stage).toHaveAttribute('data-state', 'live', { timeout: 30_000 })
    await expect(stage).toHaveAttribute('data-sheet', '0')
    await page.evaluate(() => window.scrollTo({ top: Math.ceil(innerHeight * 1.25), behavior: 'instant' }))
    await expect(stage).toHaveAttribute('data-sheet', '1', { timeout: 30_000 })
    await expect(stage.getByRole('link')).toHaveAttribute('href', /^\/events\/.+/)
  })

  test('the button burns the poster away', async ({ page }) => {
    await page.goto('/')
    const stage = page.getByTestId('burn-stage')
    await expect(stage).toHaveAttribute('data-state', 'live', { timeout: 30_000 })
    // The page opens with a fire of its own; the button works once that is out.
    await expect(async () => {
      await stage.getByRole('button', { name: /burn/i }).click()
      await expect(stage).toHaveAttribute('data-sheet', '1', { timeout: 8_000 })
    }).toPass({ timeout: 90_000 })
  })

  test('with less motion asked for, the button simply shows the next poster', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    const stage = page.getByTestId('burn-stage')
    await expect(stage).toHaveAttribute('data-state', 'live', { timeout: 30_000 })
    await stage.getByRole('button', { name: /burn/i }).click()
    await expect(stage).toHaveAttribute('data-sheet', '1', { timeout: 30_000 })
  })

  test('lists every night in plain links, fits the phone and passes the accessibility checks', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await expect(page.getByTestId('burn-stage')).toHaveAttribute('data-state', 'live', { timeout: 30_000 })
    for (const e of e2eEvents) {
      await expect(page.getByTestId('stretch-row').filter({ has: page.getByRole('img', { name: e.title }) })).toHaveAttribute('href', `/events/${e.slug}`)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    await expectAccessible(page, 'the poster homepage')
  })

  test('is not there while the feature is off', async ({ page }) => {
    await switchFeatures([])
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByTestId('burn-stage')).toHaveCount(0)
    await switchFeatures(['livingPoster'])
  })
})
