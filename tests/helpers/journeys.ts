import { expect, type Page } from '@playwright/test'

import { login } from './login'
import { doorUser, TICKET_EVENT_SLUG } from './seedTickets'
import { testUser } from './seedUser'

type Pick = { quantity: number; email: string; tier?: string; promoCode?: string }

/** Fills in the ticket form on the event page, ready to continue. */
export async function pickTickets(page: Page, { quantity, email, tier = 'Early bird', promoCode }: Pick) {
  await page.goto(`/events/${TICKET_EVENT_SLUG}`)
  const form = page.getByRole('form', { name: 'Buy tickets' })
  await form.getByLabel(`How many ${tier} tickets`).selectOption(String(quantity))
  await form.getByLabel('Name').fill('E2E Square Fan')
  await form.getByLabel(/^Email/).fill(email)
  if (promoCode) await form.getByLabel(/promo code/i).fill(promoCode)
  await form.getByRole('checkbox').check()
  return { form, submit: form.getByRole('button', { name: /continue to payment/i }), pay: page.getByRole('region', { name: 'Pay for tickets' }) }
}

/** Picks tickets and carries on to the card form. */
export async function holdTickets(page: Page, pick: Pick) {
  const { submit, pay } = await pickTickets(page, pick)
  await submit.click()
  const orderNumber = (await pay.getByText(/^Order /).textContent())!.replace('Order ', '')
  return { pay, orderNumber }
}

/** Refunds a paid order from its page in the admin. */
export async function refundInAdmin(page: Page, collection: 'orders' | 'merch-orders', id: number, reason: string) {
  await login({ page, user: testUser })
  await page.goto(`/admin/collections/${collection}/${id}`)
  await page.getByRole('button', { name: 'Refund order' }).click()
  await page.getByLabel('Refund reason').fill(reason)
  const reloaded = page.waitForEvent('load')
  await page.getByRole('button', { name: 'Confirm full refund' }).click()
  await reloaded
  await expect(page.getByRole('button', { name: 'Refund order' })).toHaveCount(0)
}

export async function doorLogin(page: Page) {
  await page.goto('/door')
  const form = page.getByRole('form', { name: 'Door login' })
  await form.getByLabel('Email').fill(doorUser.email)
  await form.getByLabel('Password').fill(doorUser.password)
  await form.getByRole('button', { name: 'Log in' }).click()
  await expect(page.getByText(`Logged in as ${doorUser.email}`)).toBeVisible()
}

/** Checks a ticket at the door and says what the scanner answered: ok, already or invalid. */
export async function scan(page: Page, code: string) {
  await page.getByLabel('Ticket code').fill(code)
  await page.getByRole('button', { name: 'Check' }).click()
  const result = page.getByTestId('scan-result')
  const answer = await result.getAttribute('data-result')
  const text = await result.textContent()
  // A good ticket's green screen clears itself.
  if (answer !== 'ok') await page.getByRole('button', { name: 'Next' }).click()
  await expect(result).toHaveCount(0)
  return { answer, text }
}
