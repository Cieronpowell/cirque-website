import { expect, test } from '@playwright/test'

import { expectAccessible } from '../../helpers/axe'
import { pauseMotion, pickDesign } from '../../helpers/designs'
import { cleanupContent, seedContent } from '../../helpers/seedContent'

test.describe('What’s the damage?', () => {
  // CI draws the 3D without a graphics chip, so allow for a few frames a second.
  test.setTimeout(120_000)
  test.use({ viewport: { width: 390, height: 700 } })
  test.beforeAll(async () => {
    await seedContent()
    await pickDesign('whats-the-damage')
  })
  test.afterAll(async () => {
    await pickDesign('basic')
    await cleanupContent()
  })

  test('can be smashed from the keyboard, silently, with the rest of the page still below', async ({ page }) => {
    await page.addInitScript(() => {
      window.AudioContext = class { constructor() { document.documentElement.dataset.heard = 'yes' } } as never
    })
    await page.goto('/?beat=18000')
    await expect(page.getByText('Your friend did $18,000 of damage. Beat it.')).toBeVisible()
    const swing = page.getByRole('button', { name: 'Swing' })
    await expect(swing).toBeEnabled({ timeout: 60_000 })
    await swing.press('Enter')
    await expect(page.getByTestId('damage-total')).toHaveText(/^\$[\d,]+$/, { timeout: 60_000 })
    await expect(page.locator('html')).not.toHaveAttribute('data-heard')
    await expect(page.getByRole('heading', { name: 'Upcoming' })).toBeAttached()
    await expect(page.getByTestId('event-card').first()).toBeAttached()
  })

  test('passes the accessibility checks', async ({ page }) => {
    await pauseMotion(page)
    await page.goto('/')
    await expect(page.getByRole('button', { name: 'Swing' })).toBeEnabled({ timeout: 60_000 })
    await expectAccessible(page, 'What’s the damage?', undefined, { asIs: true })
  })

  test('shows the usual sign where 3D can’t be drawn', async ({ page }) => {
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = () => null
    })
    await page.goto('/')
    await expect(page.getByText('Club nights · Guest DJs · Summer series')).toBeVisible({ timeout: 60_000 })
    await expect(page.getByRole('button', { name: 'Swing' })).toHaveCount(0)
  })

  test('shows the usual sign if the game fails to download', async ({ page }) => {
    let blocked = 0
    await page.route(/\.js(\?|$)/, async (route) => {
      const response = await route.fetch()
      if (!(await response.text()).includes('damage-total')) return route.fulfill({ response })
      blocked++
      return route.abort()
    })
    await page.goto('/')
    await expect(page.getByText('Club nights · Guest DJs · Summer series')).toBeVisible({ timeout: 60_000 })
    await expect(page.getByRole('heading', { name: 'Upcoming' })).toBeAttached()
    expect(blocked).toBeGreaterThan(0)
    await page.unrouteAll({ behavior: 'ignoreErrors' })
  })
})
