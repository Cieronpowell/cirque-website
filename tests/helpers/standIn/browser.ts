import { expect, type Locator, type Page } from '@playwright/test'

import { siteEnv, STAND_IN } from './settings'
import { CARD_DECLINED, CARD_LATE, CARD_OK, CARD_REPLY_LOST, type StandInHistory } from './square'

export const cards = {
  ok: '4111 1111 1111 1111',
  declined: '4000 0000 0000 0002',
  /** Charged, but the site never gets the answer. */
  replyLost: '4000 0000 0000 0341',
  /** The same, and Square's messages about it wait for releaseMessages. */
  late: '4000 0000 0000 0259',
}

const TOKENS = {
  [cards.ok]: CARD_OK,
  [cards.declined]: CARD_DECLINED,
  [cards.replyLost]: CARD_REPLY_LOST,
  [cards.late]: CARD_LATE,
}

/** The messages Square sends the site after a payment, and after a refund. */
export const PAID = ['payment.created', 'payment.updated']
export const REFUNDED = ['refund.created', 'refund.updated']

/** Runs in the page in place of Square's square.js: the same calls, and a frame with the same fields. */
function squareJs({ appId, locationId, tokens }: { appId: string; locationId: string; tokens: Record<string, string> }) {
  const payments = (app: string, location: string) => {
    if (app !== appId || location !== locationId) throw new Error('Wrong Square application or location')
    return {
      async card() {
        // Square's fields are in a frame, with these ids.
        const frame = document.createElement('iframe')
        const value = (id: string) => frame.contentDocument!.querySelector<HTMLInputElement>(`#${id}`)!.value.trim()
        return {
          async attach(selector: string) {
            const loaded = new Promise((resolve) => frame.addEventListener('load', resolve))
            frame.title = 'Secure Credit Card Form'
            frame.srcdoc = '<input id="cardNumber"><input id="expirationDate"><input id="cvv">'
            document.querySelector(selector)!.appendChild(frame)
            await loaded
          },
          async tokenize(details: Record<string, unknown>) {
            // Square refuses to check a card without knowing what it's for.
            if (!/^\d+\.\d\d$/.test(String(details.amount)) || details.currencyCode !== 'CAD' || details.intent !== 'CHARGE' || !details.billingContact)
              throw new Error('Bad verification details')
            const token = tokens[value('cardNumber')]
            if (!token) return { status: 'Invalid', errors: [{ message: 'Credit card number is not valid' }] }
            if (value('expirationDate') === '') return { status: 'Invalid', errors: [{ message: 'Expiration date is not valid' }] }
            if (!/^\d{3}$/.test(value('cvv'))) return { status: 'Invalid', errors: [{ message: 'CVV is not valid' }] }
            return { status: 'OK', token: `${token}-${Math.random().toString(36).slice(2)}` }
          },
          async destroy() {
            frame.remove()
            return true
          },
        }
      },
    }
  }
  Object.assign(window, { Square: { payments } })
}

/** Makes this page a new visitor (checkout limits go by address) whose browser loads the stand-in card form. */
export async function visitor(page: Page) {
  const part = () => 1 + Math.floor(Math.random() * 250)
  const ip = `10.${part()}.${part()}.${part()}`
  // Only to the site itself: another site would refuse the extra header.
  await page.route(`${siteEnv.SITE_URL}/**`, (route) => route.continue({ headers: { ...route.request().headers(), 'cf-connecting-ip': ip } }))
  const args = { appId: siteEnv.SQUARE_APPLICATION_ID, locationId: siteEnv.SQUARE_LOCATION_ID, tokens: TOKENS }
  await page.route('https://sandbox.web.squarecdn.com/v1/square.js', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: `(${squareJs})(${JSON.stringify(args)})` }),
  )
}

/** Fills in the card form and presses Pay. */
export async function payWith(form: Locator, card: string) {
  const fields = form.frameLocator('#square-card iframe')
  await fields.locator('#cardNumber').fill(card)
  await fields.locator('#expirationDate').fill('12/39')
  await fields.locator('#cvv').fill('111')
  await form.getByRole('button', { name: /^Pay \$/ }).click()
}

/** What the stand-in Square knows about one of the site's orders. */
export async function squareHistory(orderNumber: string): Promise<StandInHistory> {
  return (await fetch(`${STAND_IN}/test/history?order=${encodeURIComponent(orderNumber)}`)).json()
}

/** Waits for Square to tell the site about a payment or refund, in any order, and checks that the site accepted it. */
export async function webhooksDelivered(orderNumber: string, types: string[]) {
  await expect
    .poll(async () => (await squareHistory(orderNumber)).webhooks.map((w) => `${w.type} ${w.status}`).sort(), { timeout: 15_000 })
    .toEqual(types.map((t) => `${t} 200`).sort())
}

/** Lets Square's messages about a payment with the late card through. */
export async function releaseMessages(orderNumber: string) {
  expect((await fetch(`${STAND_IN}/test/release?order=${encodeURIComponent(orderNumber)}`)).status).toBe(200)
}

/** Refunds a payment in Square's own dashboard, not on the site. */
export async function refundInSquare(paymentId: string, cents: number) {
  const res = await fetch(`${STAND_IN}/test/dashboard-refund`, {
    method: 'POST',
    body: JSON.stringify({ payment_id: paymentId, amount_money: { amount: cents, currency: 'CAD' } }),
  })
  expect(res.status).toBe(200)
}

export type SentEmail = { to: string; subject: string; html: string; text: string; replyTo?: string }

/** Emails the site has sent to an address, oldest first. */
export async function emailsTo(address: string): Promise<SentEmail[]> {
  return (await fetch(`${STAND_IN}/test/emails?to=${encodeURIComponent(address)}`)).json()
}
