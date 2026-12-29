import { expect, test, type Page } from '@playwright/test'

import { expectAccessible } from '../helpers/axe'
import { cleanupContent, e2eDJs, seedContent } from '../helpers/seedContent'
import { cleanupTickets, seedTicketedEvent, switchFeatures, TICKET_EVENT_SLUG } from '../helpers/seedTickets'

const PHONE = { width: 390, height: 844 }
const sandIsUp = (page: Page) => expect(page.locator('html')).toHaveAttribute('data-ring', 'on', { timeout: 20_000 })

// CI has no graphics chip, so Chromium draws in software.
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } })

test.describe('The Ring', () => {
  test.beforeAll(async () => {
    await seedContent()
    await seedTicketedEvent()
  })
  test.beforeEach(async () => switchFeatures(['soundSite']))
  test.afterAll(async () => {
    await switchFeatures([])
    await cleanupTickets()
    await cleanupContent()
  })

  test('is nowhere to be seen while the feature is off', async ({ page }) => {
    await switchFeatures([])
    for (const path of ['/', `/events/${TICKET_EVENT_SLUG}`]) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await expect(page.getByTestId('ring-stage')).toHaveCount(0)
      await expect(page.getByTestId('ring-scene')).toHaveCount(0)
    }
  })

  test('the homepage lists the next nights, each with a link to its page', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('The Cirque')
    const night = page.getByTestId('ring-night').first()
    await expect(night).toContainText('Sounds like')
    const title = await night.getByRole('heading', { level: 2 }).innerText()
    await night.getByRole('link').click()
    await expect(page).toHaveURL(/\/events\/.+/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title)
  })

  test('sound starts only when asked, follows the visitor to an event, and stops', async ({ page }) => {
    await page.goto('/')
    await sandIsUp(page)
    await expect(page.getByTestId('ring-deck')).toHaveCount(0)
    await page.getByRole('button', { name: 'Let the sound in' }).click()
    const deck = page.getByTestId('ring-deck')
    await expect(deck).toContainText('BPM')
    await expect(deck.getByRole('button', { name: 'Turn sound off' })).toBeVisible()
    await deck.getByRole('link', { name: 'Tickets' }).click()
    await expect(page).toHaveURL(/\/events\//)
    await deck.getByRole('button', { name: 'Turn sound off' }).click()
    await expect(page.getByRole('button', { name: 'Hear this night' })).toBeVisible()
  })

  test('tapping a DJ plays them, and tapping again stops them', async ({ page }) => {
    await page.goto('/')
    await sandIsUp(page)
    const dj = page.getByRole('button', { name: new RegExp(`Hear ${e2eDJs[0].name}`) })
    await dj.click()
    await expect(page.getByTestId('ring-deck')).toContainText(e2eDJs[0].name)
    await page.getByRole('button', { name: new RegExp(`Stop ${e2eDJs[0].name}`) }).click()
    await expect(page.getByTestId('ring-deck')).not.toContainText(e2eDJs[0].name)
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
      await page.setViewportSize(viewport)
      for (const path of ['/', `/events/${TICKET_EVENT_SLUG}`]) {
        await page.goto(path)
        await sandIsUp(page)
        await expectAccessible(page, `${path} (${size})`)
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
