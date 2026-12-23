import { expect, test } from '@playwright/test'
import { getPayload } from 'payload'

import { backupStores } from '../../src/lib/backups/stores'
import { cronToken } from '../../src/lib/cronAuth'
import config from '../../src/payload.config.js'
import { login } from '../helpers/login'
import { switchFeatures } from '../helpers/seedTickets'
import { cleanupTestUser, seedTestUser, testUser } from '../helpers/seedUser'

const PHOTO = 'e2e-backup-photo.txt'
const stores = async () => backupStores(await getPayload({ config }))

const emptyBackups = async () => {
  const { backups } = await stores()
  const { objects } = await backups.list()
  if (objects.length) await backups.delete(objects.map((o) => o.key))
}

test.describe('Automatic backups', () => {
  test.beforeAll(async () => {
    await seedTestUser()
    await emptyBackups()
    await (await stores()).photos.put(PHOTO, 'the photo')
  })
  test.afterAll(async () => {
    await switchFeatures([])
    await emptyBackups()
    await (await stores()).photos.delete(PHOTO)
    await cleanupTestUser()
  })

  test('Home warns until the hourly job has made a backup, and only while the feature is on', async ({ page, request }) => {
    const authorization = `Cron ${await cronToken(process.env.PAYLOAD_SECRET!)}`
    const runJob = async () => (await request.post('/api/cron/backup', { headers: { authorization } })).json()
    const warning = page.getByText('No backup has been made yet')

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
})
