import { AxeBuilder } from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

import { login } from '../helpers/login'
import { cleanupContent, seedPlannedEvent } from '../helpers/seedContent'
import { switchFeatures } from '../helpers/seedTickets'
import { cleanupTestUser, seedTestUser, testUser } from '../helpers/seedUser'

const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }

test.describe('Planning an event on a phone', () => {
  let page: Page
  let id: number | string
  const title = `E2E Planned Night ${Date.now()}`
  const tab = (name: string) => page.goto(`/admin/collections/events/${id}/${name}`)

  test.beforeAll(async ({ browser }) => {
    await seedTestUser('superadmin')
    await switchFeatures(['runSheet', 'moneyForecast'])
    id = await seedPlannedEvent(title)
    page = await (await browser.newContext(PHONE)).newPage()
    await login({ page, user: testUser })
  })
  test.afterAll(async () => {
    await switchFeatures([])
    await cleanupTestUser()
    await cleanupContent()
  })

  /** The things every screen has to get right on a phone. */
  const checkScreen = async (p: Page, scope: string) => {
    expect(await p.evaluate(() => document.documentElement.scrollWidth), 'page width').toBeLessThanOrEqual(390)
    const { violations } = await new AxeBuilder({ page: p }).include(scope).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([])
  }

  test('plan the night, run late, and share it with the crew', async ({ browser }) => {
    await tab('run-sheet')
    await page.getByRole('button', { name: 'Fill it in from the lineup' }).click()
    const sheet = page.getByTestId('run-sheet')
    await expect(sheet).toContainText('E2E Opener')
    await expect(page.getByText('Saved', { exact: true })).toBeVisible()
    await expect(page.getByText(/music from doors to close/)).toBeVisible()
    await checkScreen(page, '.plan')

    // The crew link, opened by someone with no login.
    await page.getByRole('button', { name: 'Make a crew link' }).click()
    const href = (await page.locator('.plan-url').getAttribute('href'))!
    const crew = await (await browser.newContext(PHONE)).newPage()
    const path = new URL(href).pathname
    const res = await crew.goto(path)
    expect(res!.headers()['referrer-policy']).toBe('same-origin')
    await expect(crew.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
    await expect(crew.getByRole('heading', { name: title })).toBeVisible()
    // The event started half an hour ago, so the first of the two is on.
    await expect(crew.getByTestId('crew-now')).toContainText('E2E Opener')
    await expect(crew.getByTestId('crew-sheet')).not.toContainText('Pay the DJs')
    await crew.getByRole('button', { name: 'E2E Closer' }).click()
    await expect(crew.getByRole('status')).toContainText('E2E Closer: you’re on at')
    await checkScreen(crew, 'main')

    // Runs late on the admin's phone, and the crew's page follows.
    const before = await crew.getByTestId('crew-now').textContent()
    await page.getByRole('button', { name: 'On the night' }).click()
    await expect(page.getByTestId('now')).toContainText('E2E Opener')
    await page.getByRole('button', { name: '+15 min' }).click()
    await expect(page.getByRole('alert').filter({ hasText: 'after closing' })).toBeVisible()
    await checkScreen(page, '.plan')
    await page.getByRole('button', { name: 'Trim the sets left' }).click()
    await expect(page.getByText('Saved', { exact: true })).toBeVisible()
    await crew.reload()
    await expect(crew.getByTestId('crew-now')).not.toHaveText(before!)

    // It is all still there after a reload, and opens on the live view because it's tonight.
    await page.reload()
    await expect(page.getByTestId('now')).toContainText('E2E Opener')

    // Turning the link off shuts the page.
    await page.getByRole('button', { name: 'Plan', exact: true }).click()
    await page.getByRole('button', { name: 'Turn it off' }).click()
    await expect(page.getByText('The link no longer works.')).toBeVisible()
    expect((await crew.goto(path))!.status()).toBe(404)
    await expect(crew.getByRole('heading', { name: 'This link isn’t working' })).toBeVisible()
    await crew.context().close()
  })

  test('work out how many people the night needs', async () => {
    await tab('forecast')
    const verdict = page.getByTestId('verdict')
    await expect(verdict).toContainText('What will this night cost?')
    await page.getByLabel('Amount for DJ fees').fill('1000')
    await expect(verdict).toContainText(/You need \d+ people to cover the costs/)
    const needs = async () => Number(/need (\d+)/.exec((await verdict.textContent())!)![1])
    const before = await needs()
    await page.getByRole('button', { name: '+$5' }).click()
    expect(await needs()).toBeLessThan(before)
    await page.getByRole('slider').fill('0')
    await expect(page.getByTestId('profit')).toHaveText('$1,000 loss')
    await expect(page.getByText('Saved', { exact: true })).toBeVisible()
    await checkScreen(page, '.plan')

    // Costs are kept; the price try-out isn't.
    await page.reload()
    await expect(page.getByLabel('Amount for DJ fees')).toHaveValue('1000')
    expect(await needs()).toBe(before)
    await tab('overview')
    await expect(page.getByTestId('event-forecast')).toContainText(`Needs ${before} people`)
  })

  test('both tabs are gone while the features are off', async () => {
    await tab('overview')
    await expect(page.locator('.doc-tab', { hasText: 'Run sheet' })).toHaveCount(1)
    await switchFeatures([])
    try {
      await tab('overview')
      await expect(page.locator('.doc-tab', { hasText: 'Overview' })).toHaveCount(1)
      await expect(page.locator('.doc-tab', { hasText: /Run sheet|Forecast/ })).toHaveCount(0)
      await tab('run-sheet')
      await expect(page.getByText('The run sheet is switched off.')).toBeVisible()
      await tab('forecast')
      await expect(page.getByText('The money forecast is switched off.')).toBeVisible()
    } finally {
      await switchFeatures(['runSheet', 'moneyForecast'])
    }
  })
})
