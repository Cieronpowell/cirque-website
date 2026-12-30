import { expect, test } from '@playwright/test'

import { expectAccessible } from '../helpers/axe'
import { cleanupTickets, deleteUnsharedShots, moveNight, seedTicketedEvent, shareShots, switchFeatures, TICKET_EVENT_SLUG } from '../helpers/seedTickets'

test.use({ viewport: { width: 390, height: 844 } })
// A pretend camera, so the test needs no hardware and no permission.
test.beforeEach(({ page }) =>
  page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const el = Object.assign(document.createElement('canvas'), { width: 1280, height: 960 })
      const c = el.getContext('2d')!
      setInterval(() => {
        c.fillStyle = `hsl(${(Date.now() / 20) % 360} 80% 50%)`
        c.fillRect(0, 0, el.width, el.height)
      }, 50)
      return el.captureStream(20)
    }
  }),
)

test.describe.serial('Night camera', () => {
  let orderUrl = ''
  let cameraUrl = ''

  test.beforeAll(async () => {
    await seedTicketedEvent()
    await switchFeatures(['nightCamera'])
  })
  test.afterAll(async () => {
    await switchFeatures([])
    await cleanupTickets()
  })

  test('before the night, a ticket says it has a camera, which is closed', async ({ page }) => {
    await moveNight(3)
    await page.goto(`/events/${TICKET_EVENT_SLUG}`)
    const form = page.getByRole('form', { name: 'Buy tickets' })
    await form.getByLabel('How many Early bird tickets').selectOption('1')
    await form.getByLabel('Name', { exact: true }).fill('E2E Snapper')
    await form.getByLabel(/^Email/).fill('e2e-snapper@example.com')
    await form.getByRole('checkbox').check()
    await form.getByRole('button', { name: /continue to payment/i }).click()
    await page.getByLabel(/card number/i).fill('4111 1111 1111 1111')
    await page.getByRole('button', { name: /^Pay \$/ }).click()
    await page.waitForURL(/\/tickets\/order\//)
    orderUrl = page.url()
    await expect(page.getByTestId('camera-note')).toContainText('Your ticket comes with a disposable camera.')
    cameraUrl = `/tickets/camera/${await page.getByTestId('ticket').locator('.font-mono').textContent()}`
    await page.goto(cameraUrl)
    await expect(page.getByRole('heading', { name: '12 shots, one night' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Open the camera' })).toHaveCount(0)
  })

  test('on the night, a fan winds on, shoots, and never sees the photo', async ({ page }) => {
    await moveNight(0)
    await page.goto(orderUrl)
    await page.getByRole('link', { name: 'Open the camera for ticket 1' }).click()
    await page.getByRole('button', { name: 'Open the camera' }).click()
    const shutter = page.getByRole('button', { name: 'Take a photo' })
    await expect(shutter).toHaveAttribute('aria-disabled', 'true')
    for (const left of ['11', '10']) {
      await page.getByRole('button', { name: /Wind on/ }).click()
      await expect(page.getByRole('button', { name: 'Ready to shoot' })).toBeVisible()
      const saved = page.waitForResponse((r) => r.url().endsWith('/shots') && r.request().method() === 'POST')
      await shutter.click()
      expect((await saved).status()).toBe(200)
      await expect(page.getByTestId('shots-left')).toContainText(left)
    }
    await expect(page.getByRole('status')).toHaveText('Got it. No peeking.')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    await expectAccessible(page, 'camera')
    // What's left is remembered.
    await page.reload()
    await expect(page.getByRole('heading', { name: '10 shots left' })).toBeVisible()
  })

  test('the next day the photos are there to save, and picked ones are on the event page', async ({ page }) => {
    await moveNight(-3)
    await page.goto(cameraUrl)
    const prints = page.getByTestId('prints').getByRole('img')
    await expect(prints).toHaveCount(2)
    const size = () => prints.first().evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight])
    await expect.poll(size).toEqual([1080, 1440])
    await expect(page.getByText(/^Save the ones you want by .+ After that we delete them\.$/)).toBeVisible()
    await expectAccessible(page, 'photos')

    await page.goto(`/events/${TICKET_EVENT_SLUG}`)
    await expect(page.getByRole('heading', { name: 'From the floor' })).toHaveCount(0)
    await shareShots(1)
    await page.reload()
    await expect(page.getByRole('heading', { name: 'From the floor' })).toBeVisible()
    await expect(prints).toHaveCount(1)
    await prints.first().scrollIntoViewIfNeeded()
    await expect.poll(size).toEqual([1080, 1440])
    await expectAccessible(page, 'event page with guest photos')
  })

  test('a month later, the page says the photos were deleted', async ({ page }) => {
    await moveNight(-40)
    await deleteUnsharedShots()
    await page.goto(cameraUrl)
    // The one on the event page is kept.
    await expect(page.getByTestId('prints').getByRole('img')).toHaveCount(1)
    await expect(page.getByText(/Save the ones you want/)).toHaveCount(0)
    await shareShots(1, 'new')
    await deleteUnsharedShots()
    await page.reload()
    await expect(page.getByText(/We delete photos 30 days after they develop/)).toBeVisible()
  })

  test('switched off, there is no sign of it', async ({ page }) => {
    await moveNight(0)
    await switchFeatures([])
    expect((await page.goto(cameraUrl))!.status()).toBe(404)
    await page.goto(orderUrl)
    await expect(page.getByTestId('ticket')).toHaveCount(1)
    await expect(page.getByRole('link', { name: /camera/ })).toHaveCount(0)
  })
})
