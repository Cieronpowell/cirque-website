import { expect, test } from '@playwright/test'

import { NIGHTLY_SLUG } from '../../src/seed/nightlyEvent'
import { DEV_SITE, throughAccess } from './site'

/**
 * Buys a ticket on the dev site with Square's test card, through Square's real card form, then
 * refunds it in Square. The order page only changes to "refunded" if Square's message reached us.
 */
const SANDBOX = 'https://connect.squareupsandbox.com'
const LOCAL = /^http:\/\/localhost:\d+$/

type Answer = { errors?: unknown; payments?: Array<{ id: string; reference_id?: string; status: string; amount_money: object }> }

const square = async (path: string, body?: object) => {
  const api = process.env.SQUARE_SANDBOX_API || SANDBOX
  // Never the real Square, whatever the settings say.
  if (api !== SANDBOX && !LOCAL.test(api)) throw new Error(`${api} is not Square's sandbox`)
  const res = await fetch(`${api}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${process.env.SQUARE_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  })
  const json = (await res.json()) as Answer
  if (!res.ok) throw new Error(`Square answered ${res.status}: ${JSON.stringify(json.errors)}`)
  return json
}

// Trying again would buy a second ticket and leave the first one unrefunded.
test.describe.configure({ retries: 0, timeout: 180_000 })

test('a ticket can be bought and refunded on the dev site', async ({ page, baseURL }) => {
  test.skip(baseURL !== DEV_SITE && !LOCAL.test(baseURL ?? ''), 'Only ever buys on the dev site')
  await throughAccess(page, baseURL!)
  const started = new Date(Date.now() - 60_000).toISOString()

  await page.goto(`/events/${NIGHTLY_SLUG}`)
  const form = page.getByRole('form', { name: 'Buy tickets' })
  await form.getByLabel('How many Test ticket tickets').selectOption('1')
  await form.getByLabel('Name').fill('Nightly Test')
  // Resend's own test inbox. A new address each time, as one can only hold tickets once.
  await form.getByLabel(/^Email/).fill(`delivered+nightly-${Date.now()}@resend.dev`)
  await form.getByRole('checkbox').check()
  await form.getByRole('button', { name: /continue to payment/i }).click()

  const pay = page.getByRole('region', { name: 'Pay for tickets' })
  await expect(pay.getByText(/^Square test mode/)).toBeVisible()
  const orderNumber = (await pay.getByText(/^Order /).textContent())!.replace('Order ', '')
  const card = pay.frameLocator('#square-card iframe')
  await card.locator('#cardNumber').fill('4111 1111 1111 1111')
  await card.locator('#expirationDate').fill('12/39')
  await card.locator('#cvv').fill('111')
  // Square asks for this depending on the card's country.
  const postalCode = card.locator('#postalCode')
  if (await postalCode.isVisible()) await postalCode.fill('V8E 0A1')
  await pay.getByRole('button', { name: /^Pay \$/ }).click()

  await page.waitForURL(/\/tickets\/order\//)
  await expect(page.getByRole('heading', { level: 1 })).toContainText("You're in")
  await expect(page.getByTestId('ticket')).toHaveCount(1)

  // Square can take a few seconds to list a new payment.
  let mine: NonNullable<Answer['payments']> = []
  await expect(async () => {
    const { payments = [] } = await square(`/v2/payments?begin_time=${encodeURIComponent(started)}&limit=100`)
    mine = payments.filter((p) => p.reference_id === orderNumber)
    expect(mine).toMatchObject([{ status: 'COMPLETED' }])
  }).toPass({ timeout: 30_000 })
  await square('/v2/refunds', {
    idempotency_key: `nightly-${orderNumber}`,
    payment_id: mine[0].id,
    amount_money: mine[0].amount_money,
    reason: 'Nightly test',
  })
  await expect(async () => {
    await page.reload()
    await expect(page.getByText('This order was refunded. Its tickets no longer work.')).toBeVisible({ timeout: 2_000 })
  }).toPass({ timeout: 60_000 })
})
