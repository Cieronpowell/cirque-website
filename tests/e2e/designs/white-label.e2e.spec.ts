import { expect, test, type Page } from '@playwright/test'

import { expectAccessible } from '../../helpers/axe'
import { pauseMotion, pickDesign } from '../../helpers/designs'
import { cleanupContent, seedContent } from '../../helpers/seedContent'

const record = (page: Page) => page.locator('.wl-record')
/** Test machines have no graphics chip, so ask for the 3D record by name. */
const force3D = (page: Page) => page.addInitScript(() => localStorage.setItem('cirque-white-label', 'force'))
const canDraw = (page: Page) => page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'))

test.describe('White Label', () => {
  test.beforeAll(async () => {
    await seedContent()
    await pickDesign('white-label')
  })
  test.afterAll(async () => {
    await pickDesign('basic')
    await cleanupContent()
  })

  test('without 3D it is an ordinary homepage with everything on it', async ({ page }) => {
    await pauseMotion(page)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    const main = page.locator('main')
    await expect(page.getByRole('heading', { level: 1, name: 'The Cirque' })).toBeVisible()
    for (const name of ['CAMUKG', 'Residents', 'Past nights']) await expect(main.getByRole('heading', { level: 2, name })).toBeVisible()
    for (const name of ['Ruffneck', 'Suski']) await expect(main.getByRole('listitem').filter({ hasText: name }).first()).toBeVisible()
    await expect(main.getByRole('form', { name: 'Newsletter signup' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Rewind' })).toHaveCount(0)
    await expectAccessible(page, 'White Label, plain', undefined, { asIs: true })
    await page.setViewportSize({ width: 320, height: 640 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
    await main.getByRole('link', { name: 'All events' }).first().click()
    await expect(page).toHaveURL(/\/events$/)
  })

  test('draws the record, and Rewind goes back to the top and turns it over', async ({ page }) => {
    test.slow()
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await force3D(page)
    // Stills only, so a slow test machine draws a handful of frames.
    await pauseMotion(page)
    await page.setViewportSize({ width: 390, height: 700 })
    await page.goto('/')
    test.skip(!(await canDraw(page)), 'This browser has no WebGL')
    await expect(record(page)).toHaveAttribute('data-wl', 'live', { timeout: 60_000 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    await expectAccessible(page, 'White Label, 3D', undefined, { asIs: true })

    await expect(record(page)).toHaveAttribute('data-side', 'A')
    await page.getByRole('button', { name: 'Rewind' }).click()
    await expect(record(page)).toHaveAttribute('data-side', 'B')
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
    expect(errors).toEqual([])
  })

  test('waits for someone filling in the sign-up before it changes the page', async ({ page }) => {
    test.slow()
    await force3D(page)
    await pauseMotion(page)
    // Hold the drawing code back until the field is in use, as on a slow connection.
    let open = () => {}
    const typing = new Promise<void>((done) => (open = done))
    await page.route(/\.js(\?|$)/, async (route) => {
      const response = await route.fetch()
      const body = await response.text()
      if (body.includes('WebGLRenderer')) await typing
      await route.fulfill({ response, body })
    })
    await page.setViewportSize({ width: 390, height: 700 })
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    test.skip(!(await canDraw(page)), 'This browser has no WebGL')
    const email = page.locator('main').getByRole('form', { name: 'Newsletter signup' }).getByRole('textbox').first()
    await email.focus()
    open()
    await page.waitForTimeout(3000)
    await expect(record(page)).not.toHaveAttribute('data-wl', 'live')
    await email.blur()
    await expect(record(page)).toHaveAttribute('data-wl', 'live', { timeout: 60_000 })
    // Still at the sign-up, not moved to another part of the page.
    await expect(email).toBeInViewport()
  })

  test('in motion it reaches CAMUKG silently, pauses, and gives the words back if the graphics chip drops out', async ({ page }) => {
    test.slow()
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await force3D(page)
    await page.addInitScript(() => {
      const w = window as unknown as { sounds: number }
      w.sounds = 0
      window.AudioContext = class extends window.AudioContext {
        constructor() {
          super()
          w.sounds++
        }
      }
    })
    // Small, because this one draws every frame without a graphics chip.
    await page.setViewportSize({ width: 320, height: 480 })
    await page.goto('/')
    test.skip(!(await canDraw(page)), 'This browser has no WebGL')
    await expect(record(page)).toHaveAttribute('data-wl', 'live', { timeout: 60_000 })
    const drop = page.locator('[data-wl-chapter=drop]')
    await drop.evaluate((el) => window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY + 100, behavior: 'instant' }))
    await expect(drop.getByRole('link')).toBeInViewport()
    await page.evaluate(() => document.documentElement.setAttribute('data-motion', 'paused'))
    await expect(record(page)).toHaveAttribute('data-wl', 'live')
    expect(await page.evaluate(() => (window as unknown as { sounds: number }).sounds)).toBe(0)
    await expect(page.locator('audio, video')).toHaveCount(0)

    await page.getByTestId('white-label').evaluate((el: HTMLCanvasElement) => el.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext())
    await expect(record(page)).not.toHaveAttribute('data-wl', 'live')
    // Still at the same part of the page, now as plain words.
    await expect(drop.getByRole('heading', { name: 'CAMUKG' })).toBeInViewport()
    expect(errors).toEqual([])
  })
})
