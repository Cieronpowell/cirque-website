import { expect, test } from '@playwright/test'
import { getPayload } from 'payload'

import { backupStores } from '../../src/lib/backups/stores'
import { cronToken } from '../../src/lib/cronAuth'
import config from '../../src/payload.config.js'
import { login } from '../helpers/login'
import { switchFeatures } from '../helpers/seedTickets'
import { cleanupTestUser, seedTestUser, testUser } from '../helpers/seedUser'

const PHOTO = 'e2e-backup-photo.txt'
const password = 'e2e-backups-pass-1'
const boss = { email: 'e2e-backups-super@example.com', password }
const admin = { email: 'e2e-backups-admin@example.com', password }
const removeLogins = async () =>
  (await getPayload({ config })).delete({ collection: 'users', where: { email: { in: [boss.email, admin.email] } } })

const stores = async () => backupStores(await getPayload({ config }))

const emptyBackups = async () => {
  const { backups } = await stores()
  const { objects } = await backups.list()
  if (objects.length) await backups.delete(objects.map((o) => o.key))
}

test.describe('Automatic backups', () => {
  test.beforeAll(async () => {
    await seedTestUser()
    await removeLogins()
    const payload = await getPayload({ config })
    await payload.create({ collection: 'users', data: { ...boss, role: 'superadmin' } })
    await payload.create({ collection: 'users', data: { ...admin, role: 'admin' } })
    await emptyBackups()
    await (await stores()).photos.put(PHOTO, 'the photo')
  })
  test.afterAll(async () => {
    await switchFeatures([])
    await emptyBackups()
    await (await stores()).photos.delete(PHOTO)
    await removeLogins()
    await cleanupTestUser()
  })

  test('Home warns until the hourly job has made a backup, and only while the feature is on', async ({ page, request }) => {
    const authorization = `Cron ${await cronToken(process.env.PAYLOAD_SECRET!)}`
    const runJob = async () => (await request.post('/api/cron/backup', { headers: { authorization } })).json()
    const warning = page.getByText('No nightly backup has been made yet')

    await switchFeatures([])
    expect(await runJob()).toEqual({ ok: true, off: true })
    await login({ page, user: testUser })
    await page.goto('/admin')
    await expect(page.getByRole('region', { name: /Needs you/ })).toBeVisible()
    await expect(warning).toHaveCount(0)

    await switchFeatures(['backups'])
    await page.reload()
    await expect(warning).toBeVisible()

    expect((await request.post('/api/cron/backup')).status()).toBe(401)
    expect(await runJob()).toMatchObject({ ok: true, database: expect.stringMatching(/^daily\//), photos: { left: 0 } })
    expect(await (await (await stores()).backups.get(`photos/${PHOTO}`))?.text()).toBe('the photo')
    await page.reload()
    await expect(page.getByRole('region', { name: /Needs you/ })).toBeVisible()
    await expect(warning).toHaveCount(0)
  })
  test('a super admin sees the backups and makes one, and nobody else gets the page', async ({ page }) => {
    await emptyBackups()
    await switchFeatures([])
    await login({ page, user: boss })
    await page.goto('/admin/backups')
    await expect(page.getByRole('heading', { name: 'Backups', exact: true })).toHaveCount(0)

    await switchFeatures(['backups'])
    await page.goto('/admin')
    // The menu starts closed. The click is tried again until the page has woken up enough to open it.
    const link = page.locator('.cirque-quicknav a[href="/admin/backups"]')
    await expect(async () => {
      if (!(await page.locator('.template-default--nav-open').count())) await page.locator('.template-default__nav-toggler').click()
      await link.click({ timeout: 2000 })
    }).toPass()
    await expect(page.getByRole('heading', { name: 'Backups', exact: true })).toBeVisible()
    await expect(page.getByText('No nightly backup has been made yet')).toBeVisible()
    await page.getByRole('button', { name: 'Back up now' }).click()
    await expect(page.getByText(/^Done/)).toBeVisible({ timeout: 60_000 })
    await expect(page.getByRole('table', { name: 'Nightly copies' })).toContainText('Made with Back up now')
    // It doesn't stand in for the night's copy, which the hourly job then makes.
    await expect(page.getByText('No nightly backup has been made yet')).toBeVisible()
    const authorization = `Cron ${await cronToken(process.env.PAYLOAD_SECRET!)}`
    expect((await page.request.post('/api/cron/backup', { headers: { authorization } })).status()).toBe(200)
    await page.reload()
    await expect(page.getByText('All backed up')).toBeVisible()

    await page.context().clearCookies()
    await login({ page, user: admin })
    await expect(page.locator('.cirque-quicknav')).toBeAttached()
    await expect(page.locator('a[href="/admin/backups"]')).toHaveCount(0)
    await page.goto('/admin/backups')
    await expect(page.getByRole('button', { name: 'Back up now' })).toHaveCount(0)
    expect((await page.request.post('/api/backups/now')).status()).toBe(403)

    await page.context().clearCookies()
    await page.goto('/admin/backups')
    await expect(page).toHaveURL(/\/admin\/login/)
  })
})
