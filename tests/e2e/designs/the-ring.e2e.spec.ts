import { expect, test, type Page } from '@playwright/test'

import { expectAccessible } from '../../helpers/axe'
import { pauseMotion, pickDesign } from '../../helpers/designs'
import { cleanupContent, e2eDJs, seedContent } from '../../helpers/seedContent'
import { cleanupTickets, seedTicketedEvent, TICKET_EVENT_SLUG } from '../../helpers/seedTickets'

const PHONE = { width: 390, height: 844 }
const sandIsUp = (page: Page) => expect(page.locator('html')).toHaveAttribute('data-ring', 'on', { timeout: 20_000 })

// CI has no graphics chip, so Chromium draws in software.
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } })

test.describe('The Ring', () => {
  test.beforeAll(async () => {
    await seedContent()
    await seedTicketedEvent()
  })
  test.beforeEach(async () => pickDesign('the-ring'))
  test.afterAll(async () => {
    await pickDesign('basic')
    await cleanupTickets()
    await cleanupContent()
  })

  test('the homepage lists the next nights, each with a link to its page', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('The Cirque')
    const night = page.getByTestId('ring-night').first()
    const title = await night.getByRole('heading', { level: 2 }).innerText()
    await night.getByRole('link').click()
    await expect(page).toHaveURL(/\/events\/.+/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title)
  })

  test('makes no sound, and keeps tickets in reach while scrolling', async ({ page }) => {
    await page.addInitScript(() => {
      window.AudioContext = class { constructor() { document.documentElement.dataset.heard = 'yes' } } as never
    })
    await page.goto('/')
    await sandIsUp(page)
    await expect(page.getByTestId('ring-deck')).toHaveCount(0)
    await page.getByTestId('ring-night').first().scrollIntoViewIfNeeded()
    await page.getByTestId('ring-deck').getByRole('link', { name: 'Tickets' }).click()
    await expect(page).toHaveURL(/\/events\//)
    await expect(page.locator('html')).not.toHaveAttribute('data-heard')
    await expect(page.locator('audio, video')).toHaveCount(0)
  })

  test('tapping a DJ shows their shape, and tapping again puts it away', async ({ page }) => {
    await page.goto('/')
    await sandIsUp(page)
    const dj = page.getByRole('button', { name: new RegExp(`shape of ${e2eDJs[0].name}`) })
    await dj.click()
    await expect(dj).toHaveAttribute('aria-pressed', 'true')
    await dj.click()
    await expect(dj).toHaveAttribute('aria-pressed', 'false')
  })

  test('an email makes a shape that can be saved', async ({ page }) => {
    await page.goto('/')
    await sandIsUp(page)
    const save = page.getByRole('button', { name: /save your shape/i })
    await expect(save).toHaveCount(0)
    await page.getByRole('textbox', { name: 'Your email' }).fill('e2e-shape@example.com')
    const download = page.waitForEvent('download')
    await save.click()
    expect((await download).suggestedFilename()).toBe('my-shape-the-cirque.png')
  })

  test('without WebGL the page still reads and sells', async ({ page }) => {
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
        return kind === 'webgl2' ? null : (get as (...a: unknown[]) => unknown).call(this, kind, ...rest)
      } as typeof get
    })
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveCSS('opacity', '1')
    await expect(page.getByTestId('ring-stage')).toBeHidden()
    await expect(page.getByTestId('ring-night').first().getByRole('link')).toBeVisible()
  })

  for (const [size, viewport] of [['phone', PHONE], ['desktop', { width: 1280, height: 900 }]] as const) {
    test(`passes the accessibility checks on a ${size}`, async ({ page }) => {
      await pauseMotion(page)
      await page.setViewportSize(viewport)
      for (const path of ['/', `/events/${TICKET_EVENT_SLUG}`]) {
        await page.goto(path)
        await sandIsUp(page)
        await expectAccessible(page, `${path} (${size})`, undefined, { asIs: true })
      }
    })
  }

  test('nothing runs off the side at 320px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    for (const path of ['/', `/events/${TICKET_EVENT_SLUG}`]) {
      await page.goto(path)
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(320)
    }
  })
})
