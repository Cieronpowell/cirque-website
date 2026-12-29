import { expect, test, type Page } from '@playwright/test'
import { getPayload } from 'payload'

import { DEFAULT_DESIGN, DESIGNS, type DesignKey } from '../../../src/designs/list'
import config from '../../../src/payload.config.js'
import { expectAccessible } from '../../helpers/axe'
import { pickDesign } from '../../helpers/designs'
import { login } from '../../helpers/login'
import { cleanupContent, seedContent } from '../../helpers/seedContent'

const password = 'e2e-designs-pass-1'
const boss = { email: 'e2e-designs-super@example.com', password }
const admin = { email: 'e2e-designs-admin@example.com', password }
const PAGE = '/admin/globals/homepage-design'

/** Text found only in each design's browser code, to tell when it has been downloaded. */
const MARKS: Record<Exclude<DesignKey, 'basic'>, string> = {
  'last-light': 'night-clock',
  'house-lights': 'cirque-world',
  'white-label': 'cirque-white-label',
  'burn-the-bill': 'burn-stage',
  'the-ring': 'ring-stage',
  'whats-the-damage': 'damage-total',
}

/** Which designs' code a visit to the homepage downloads. */
async function downloadedOn(page: Page) {
  const files: Promise<string>[] = []
  page.on('response', (r) => {
    if (/\.js(\?|$)/.test(r.url())) files.push(r.text().catch(() => ''))
  })
  await page.goto('/', { waitUntil: 'networkidle' })
  const code = (await Promise.all(files)).join('')
  expect(code.length).toBeGreaterThan(0)
  return Object.entries(MARKS).flatMap(([key, mark]) => (code.includes(mark) ? [key] : []))
}

const removeLogins = async () => {
  const payload = await getPayload({ config })
  await payload.delete({ collection: 'users', where: { email: { in: [boss.email, admin.email] } } })
}
/** The line on the bulb-lit sign, which only the basic site shows. */
const basicSign = (page: Page) => page.getByText('Club nights · Guest DJs · Summer series')
const expectBasic = async (page: Page) => {
  await expect(basicSign(page)).toBeVisible()
  await expect(page.locator('.night, .big-top, .house-lights, .wl, [data-bill], [data-testid=ring-stage], [aria-label="Break into the party"]')).toHaveCount(0)
}

test.describe('Homepage design', () => {
  test.beforeAll(async () => {
    await removeLogins()
    const payload = await getPayload({ config })
    await payload.create({ collection: 'users', data: { ...boss, role: 'superadmin' } })
    await payload.create({ collection: 'users', data: { ...admin, role: 'admin' } })
    await seedContent()
  })
  test.beforeEach(() => pickDesign('basic'))
  test.afterAll(async () => {
    await pickDesign('basic')
    await removeLogins()
    await cleanupContent()
  })

  test('a super admin picks a design, fans get it, and the basic site comes back', async ({ page, browser }) => {
    const fan = await (await browser.newContext()).newPage()
    await fan.goto('/')
    await expectBasic(fan)

    const save = async (name: string) => {
      await page.goto(PAGE)
      await page.getByRole('radio', { name }).check()
      const saved = page.waitForResponse((r) => r.url().includes('/api/globals/homepage-design') && r.request().method() === 'POST')
      await page.getByRole('button', { name: 'Save' }).click()
      expect((await saved).status()).toBe(200)
      await expect(page.locator('label', { hasText: 'Live now' })).toContainText(name)
    }
    await login({ page, user: boss })
    await expect(page.locator(`a[href="${PAGE}"]`).first()).toBeAttached()
    await save('Last Light to First Chair')
    await fan.goto('/')
    await expect(fan.locator('.night')).toHaveCount(1)
    await expectAccessible(page, 'design picker', '.cirque-designs')

    await save('Basic site')
    await fan.goto('/')
    await expectBasic(fan)
    await fan.context().close()
  })

  test('an ordinary admin has no Homepage design page', async ({ page }) => {
    await login({ page, user: admin })
    await expect(page.locator('a[href="/admin/globals/site-settings"]').first()).toBeAttached()
    await expect(page.locator(`a[href="${PAGE}"]`)).toHaveCount(0)
    await page.goto(PAGE)
    await expect(page.getByRole('radio')).toHaveCount(0)
  })

  test("visitors download only the live design's code", async ({ browser }) => {
    for (const design of Object.keys(DESIGNS) as DesignKey[]) {
      await pickDesign(design)
      const context = await browser.newContext()
      expect(await downloadedOn(await context.newPage())).toEqual(design === DEFAULT_DESIGN ? [] : [design])
      await context.close()
    }
  })

  for (const design of (Object.keys(DESIGNS) as DesignKey[]).filter((k) => k !== DEFAULT_DESIGN)) {
    test(`a device that asks for less motion gets the basic site instead of ${design}`, async ({ page }) => {
      await pickDesign(design)
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.goto('/')
      await expectBasic(page)

      // Switching the setting off brings the design in, and on again takes it away.
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      await expect(basicSign(page)).toHaveCount(0)
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await expectBasic(page)
    })
  }
})
