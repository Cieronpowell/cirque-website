import { AxeBuilder } from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

import { cleanupContent, seedContent } from '../helpers/seedContent'
import { switchFeatures } from '../helpers/seedTickets'

test.describe('What’s the damage? homepage', () => {
  // CI draws the 3D without a graphics card, so allow for a few frames a second.
  test.setTimeout(120_000)
  test.use({ viewport: { width: 390, height: 700 } })
  test.beforeAll(async () => {
    await seedContent()
  })
  test.afterAll(async () => {
    await switchFeatures([])
    await cleanupContent()
  })

  test('is not there while switched off', async ({ page }) => {
    await switchFeatures([])
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Swing' })).toHaveCount(0)
  })

  test('can be smashed from the keyboard, with the rest of the page still below', async ({ page }) => {
    await switchFeatures(['damageHome'])
    await page.goto('/?beat=18000')
    await expect(page.getByText('Your friend did $18,000 of damage. Beat it.')).toBeVisible()
    const swing = page.getByRole('button', { name: 'Swing' })
    await expect(swing).toBeEnabled({ timeout: 60_000 })
    // Not expectAccessible: that asks for less motion, which would swap the game for the usual homepage.
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()
    expect(violations.map((v) => v.id)).toEqual([])
    await swing.press('Enter')
    await expect(page.getByTestId('damage-total')).toHaveText(/^\$[\d,]+$/, { timeout: 60_000 })
    await expect(page.getByRole('heading', { name: 'Upcoming' })).toBeAttached()
    await expect(page.getByTestId('event-card').first()).toBeAttached()
  })

  test('gives way to the usual homepage for anyone who asks for less motion', async ({ page }) => {
    await switchFeatures(['damageHome'])
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Cirque')
    await expect(page.getByRole('button', { name: 'Swing' })).toHaveCount(0)
  })
})
