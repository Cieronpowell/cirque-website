import { expect, test, type Page } from '@playwright/test'

import { login } from '../helpers/login'
import { cleanupContent, seedLinkedEvent, seedTieredEvent } from '../helpers/seedContent'
import { switchFeatures } from '../helpers/seedTickets'
import { cleanupTestUser, seedTestUser, testUser } from '../helpers/seedUser'

const LISTS = ['events', 'djs', 'venues', 'galleries', 'promo-codes', 'orders', 'tickets', 'ledger-entries', 'pages', 'team-members', 'merch', 'media', 'subscribers', 'users', 'guests', 'contacts', 'merch-orders', 'alerts']

test.describe('Admin on a phone', () => {
  let page: Page
  const stamp = Date.now()
  const title = `E2E Phone Night With Quite A Long Name ${stamp}`
  const dj = `E2E Phone DJ ${stamp}`
  let tieredId: number | string

  test.beforeAll(async ({ browser }) => {
    await seedTestUser('superadmin')
    // The last four lists, Backups and an event's planning tabs only exist while their feature is on.
    await switchFeatures(['guestList', 'contacts', 'merchShop', 'problemAlerts', 'backups', 'runSheet', 'moneyForecast'])
    await seedLinkedEvent({ dj, title })
    tieredId = await seedTieredEvent(`E2E Phone Tiers ${stamp}`)
    page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage()
    await login({ page, user: testUser })
  })

  test.afterAll(async () => {
    await switchFeatures([])
    await cleanupTestUser()
    await cleanupContent()
  })

  /** Opens the list and waits for its search box, so checks don't run on a half-drawn page. */
  const openList = async (slug: string) => {
    await page.goto(`/admin/collections/${slug}`)
    await expect(page.locator('#search-filter-input')).toBeVisible()
  }

  for (const width of [390, 320]) {
    test(`no screen runs off the side at ${width}px`, async () => {
      test.slow()
      await page.setViewportSize({ width, height: 844 })
      const fits = async (path: string) => {
        const { doc, tables } = await page.evaluate(() => ({
          doc: document.documentElement.scrollWidth,
          tables: [...document.querySelectorAll('.collection-list .table, .cirque-home__table-wrap')].filter((t) => t.scrollWidth > t.clientWidth + 1).length,
        }))
        expect.soft(doc, `${path} page width`).toBeLessThanOrEqual(width)
        expect.soft(tables, `${path} tables that scroll sideways`).toBe(0)
      }
      for (const slug of LISTS) {
        await openList(slug)
        await fits(slug)
      }
      for (const [path, ready] of [
        ['/admin', '.cirque-home'],
        ['/admin/new-event', '.cirque-wizard'],
        ['/admin/accounting', 'main'],
        ['/admin/backups', '.cirque-backups'],
        ['/admin/account', '#field-email'],
        ['/admin/upload-photos', 'h1'],
        ['/admin/globals/site-settings', '#action-save'],
        [`/admin/collections/events/${tieredId}`, '#field-title'],
        [`/admin/collections/events/${tieredId}/overview`, '.cirque-overview'],
        [`/admin/collections/events/${tieredId}/run-sheet`, '.plan'],
        [`/admin/collections/events/${tieredId}/forecast`, '.plan'],
      ]) {
        await page.goto(path)
        await expect(page.locator(ready).first()).toBeVisible()
        await fits(path)
      }
      await page.setViewportSize({ width: 390, height: 844 })
    })
  }

  test('a list shows cards with named values, and tapping anywhere on one opens it', async () => {
    await openList('events')
    await page.locator('#search-filter-input').fill(title)
    const card = page.locator('tbody tr')
    await expect(card).toHaveCount(1)
    await expect(card).toContainText(title)
    const label = await card.locator('.cell-date').evaluate((el) => getComputedStyle(el, '::before').content)
    expect(label).toBe('"Starts"')

    // The far bottom-right corner, away from the title itself.
    const box = (await card.boundingBox())!
    await page.touchscreen.tap(box.x + box.width - 20, box.y + box.height - 8)
    await page.waitForURL(/\/admin\/collections\/events\/\d+/)
  })

  test('ticking a card selects it without opening it, and only then shows the actions bar', async () => {
    await openList('events')
    const bar = page.locator('.collection-list__list-selection')
    await expect(bar).toBeHidden()
    await page.locator('tbody .cell-_select input').first().tap()
    await expect(bar).toBeVisible()
    await expect(bar).toContainText('1 selected')
    await expect(page).toHaveURL(/\/admin\/collections\/events(\?|$)/)
  })

  test('lists can still be sorted', async () => {
    await openList('events')
    await page.getByRole('button', { name: 'Sort by Title Ascending' }).tap()
    await expect(page).toHaveURL(/sort=title/)
  })

  test('boxes are big enough that an iPhone does not zoom in, and buttons fit a fingertip', async () => {
    await page.goto(`/admin/collections/events/${tieredId}`)
    await expect(page.locator('#field-title')).toBeVisible()
    const small = await page.evaluate(() =>
      [...document.querySelectorAll('input:not([type=checkbox],[type=radio],[type=hidden]), textarea, select')]
        .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16)
        .map((el) => el.id || el.className),
    )
    expect(small).toEqual([])
    expect((await page.locator('#action-save').boundingBox())!.height).toBeGreaterThanOrEqual(44)

    // The menu button looks small but answers taps in the 44px around it.
    const menu = (await page.locator('.app-header__mobile-nav-toggler').boundingBox())!
    await page.touchscreen.tap(menu.x + menu.width / 2 + 20, menu.y + menu.height / 2)
    await expect(page.getByRole('link', { name: '+ Add an event' })).toBeInViewport()
  })

  const menu = () => page.locator('.nav')
  /** A real fingertip: Playwright's own tap() scrolls the page first, which would hide a jump. */
  const touch = async (selector: string) => {
    const box = (await page.locator(selector).filter({ visible: true }).boundingBox())!
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
  }
  const openMenu = async () => {
    await touch('.app-header__mobile-nav-toggler, .template-default__nav-toggler')
    // The X, which never scrolls away: a reopened menu is still scrolled to where it was left.
    await expect(page.locator('.nav__mobile-close')).toBeInViewport()
    // Finished sliding in.
    await expect.poll(async () => (await menu().boundingBox())!.x).toBe(0)
  }
  const expectMenuClosed = async () => {
    await expect(menu()).toBeHidden()
    await expect(page.locator('.template-default__wrap')).not.toHaveAttribute('inert')
  }

  for (const [name, size] of [
    ['upright', { width: 390, height: 844 }],
    ['sideways', { width: 844, height: 390 }],
  ] as const) {
    test(`the menu slides over the page and closes every way you would expect, phone ${name}`, async () => {
      await page.setViewportSize(size)
      await openList('events')
      await expectMenuClosed()
      const list = page.locator('.collection-list')
      // Not the height, which grows while the list loads.
      const place = async () => {
        const { x, y, width } = (await list.boundingBox())!
        return { x, y, width }
      }
      const before = await place()

      await openMenu()
      expect((await menu().boundingBox())!.width).toBeLessThan(size.width - 40)
      expect(await place()).toEqual(before)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(size.width)
      await expect(page.locator('.nav__mobile-close')).toBeFocused()

      // The dimmed page beside it.
      await page.touchscreen.tap(size.width - 15, size.height / 2)
      await expectMenuClosed()
      await expect(page).toHaveURL(/\/admin\/collections\/events(\?|$)/)

      await openMenu()
      await page.locator('.nav__mobile-close').tap()
      await expectMenuClosed()

      await openMenu()
      await page.keyboard.press('Escape')
      await expectMenuClosed()

      // The page already open, then a different one.
      await openMenu()
      await page.locator('#nav-events').tap()
      await expectMenuClosed()
      await openMenu()
      await page.locator('#nav-djs').tap()
      await page.waitForURL(/\/admin\/collections\/djs/)
      await expectMenuClosed()
      await page.setViewportSize({ width: 390, height: 844 })
    })
  }

  test('the menu button stays in reach on a tablet too', async () => {
    await page.setViewportSize({ width: 820, height: 600 })
    await page.goto(`/admin/collections/events/${tieredId}`)
    await expect(page.locator('#field-title')).toBeVisible()
    await page.evaluate(() => window.scrollTo(0, 400))
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100)
    await openMenu()
    await page.setViewportSize({ width: 390, height: 844 })
  })

  test('the menu button stays in reach down a long page, and closing the menu keeps your place', async () => {
    await page.goto(`/admin/collections/events/${tieredId}`)
    await expect(page.locator('#field-title')).toBeVisible()
    // The form changes height as its parts load, which moves the page by itself. Wait until its
    // height has held for a second.
    await page.waitForFunction(() => {
      const w = window as unknown as { formHeight?: number; since?: number }
      const height = document.documentElement.scrollHeight
      if (w.formHeight !== height) Object.assign(w, { formHeight: height, since: Date.now() })
      return Date.now() - w.since! > 1000
    })
    await page.evaluate(() => window.scrollTo(0, 600))
    const place = await page.evaluate(() => window.scrollY)
    expect(place).toBeGreaterThan(100)

    // The Save bar stops below the header instead of hiding behind it.
    const header = (await page.locator('.app-header').boundingBox())!
    expect(header.y).toBe(0)
    expect((await page.locator('#action-save').boundingBox())!.y).toBeGreaterThanOrEqual(header.height)

    await openMenu()
    expect(await page.evaluate(() => window.scrollY)).toBe(place)
    await touch('.nav__mobile-close')
    await expectMenuClosed()
    expect(await page.evaluate(() => window.scrollY)).toBe(place)
  })

  test('Home puts each coming event beside its date', async () => {
    await page.goto('/admin')
    const row = page.getByRole('region', { name: 'Coming up' }).locator('tbody tr').first()
    const date = (await row.locator('td').nth(0).boundingBox())!
    const name = (await row.locator('td').nth(1).boundingBox())!
    expect(date.x + date.width).toBeLessThanOrEqual(name.x)
    expect(Math.abs(date.y - name.y)).toBeLessThan(5)
  })

  test("an event's Overview keeps each ticket's name clear of its price", async () => {
    await page.goto(`/admin/collections/events/${tieredId}/overview`)
    const row = page.getByTestId('tier-row').first()
    const name = (await row.locator('strong').boundingBox())!
    const price = (await row.locator(':scope > span').first().boundingBox())!
    expect(name.x + name.width).toBeLessThanOrEqual(price.x)
  })
})
