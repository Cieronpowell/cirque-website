import { expect, test } from '@playwright/test'
import jsQR from 'jsqr'

import { holdTickets } from '../../helpers/journeys'
import { login } from '../../helpers/login'
import { findOrder } from '../../helpers/orders'
import { cleanupTickets, seedTicketedEvent } from '../../helpers/seedTickets'
import { cleanupTestUser, seedTestUser, testUser } from '../../helpers/seedUser'
import { cards, emailsTo, payWith, visitor } from '../../helpers/standIn/browser'

test.describe('The ticket email', () => {
  test.beforeAll(async () => {
    await seedTicketedEvent()
    await seedTestUser()
  })
  test.afterAll(async () => {
    await cleanupTickets()
    await cleanupTestUser()
  })

  test('has a working QR code for each ticket and a link to them, and can be sent again', async ({ page, browser }) => {
    const email = `e2e-email-${Date.now()}@example.com`
    await visitor(page)
    const { pay, orderNumber } = await holdTickets(page, { quantity: 2, email })
    await payWith(pay, cards.ok)
    await page.waitForURL(/\/tickets\/order\//)
    await expect(page.getByTestId('ticket')).toHaveCount(2)
    const codes = await page.getByTestId('ticket').locator('.font-mono').allTextContents()
    // Square's messages arrive after the payment too, and must not send it twice.
    await expect.poll(() => findOrder('orders', orderNumber).then((o) => o.processingFee)).toBeGreaterThan(0)
    const sent = await emailsTo(email)
    expect(sent.map((e) => e.subject)).toEqual([`Your tickets: E2E Ticketed Night (${orderNumber})`])

    // Open it on a different device, as if in an email app.
    const inbox = await (await browser.newContext()).newPage()
    await inbox.route('**/e2e-inbox', (route) => route.fulfill({ contentType: 'text/html', body: sent[0].html }))
    await inbox.goto('/e2e-inbox')
    await expect(inbox.getByRole('heading', { name: "You're going to E2E Ticketed Night!" })).toBeVisible()
    await expect(inbox.getByText('Total paid: $42.00')).toBeVisible()
    const scanned = []
    for (const img of await inbox.getByRole('img', { name: /^QR code/ }).all()) {
      const pixels = await img.evaluate(async (el: HTMLImageElement) => {
        await el.decode()
        const canvas = document.createElement('canvas')
        canvas.width = el.naturalWidth
        canvas.height = el.naturalHeight
        const draw = canvas.getContext('2d')!
        draw.drawImage(el, 0, 0)
        return { data: [...draw.getImageData(0, 0, canvas.width, canvas.height).data], width: canvas.width, height: canvas.height }
      })
      scanned.push(jsQR(new Uint8ClampedArray(pixels.data), pixels.width, pixels.height)?.data)
    }
    expect(scanned.sort()).toEqual([...codes].sort())
    await inbox.getByRole('link', { name: 'open your tickets online' }).click()
    await expect(inbox.getByRole('heading', { level: 1 })).toContainText("You're in")
    await expect(inbox.getByTestId('ticket')).toHaveCount(2)
    await inbox.context().close()

    // The fan can't find it, so the team sends it again.
    await login({ page, user: testUser })
    await page.goto(`/admin/collections/orders/${(await findOrder('orders', orderNumber)).id}`)
    await page.getByRole('button', { name: 'Resend tickets' }).click()
    await expect(page.getByText('Tickets emailed again.')).toBeVisible()
    const again = await emailsTo(email)
    expect(again).toHaveLength(2)
    expect(again[1].html).toBe(again[0].html)
  })
})
