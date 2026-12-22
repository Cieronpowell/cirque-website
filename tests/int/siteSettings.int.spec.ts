// @vitest-environment node
import { sql } from '@payloadcms/db-d1-sqlite'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import { getSiteSettings } from '@/lib/data'
import { defaultCategories, defaultInstagram } from '@/lib/defaults'
import { up } from '@/migrations/20261222_001500_site_settings_defaults'
import type { SiteSetting } from '@/payload-types'

vi.mock('server-only', () => ({}))

let payload: Payload
let before: SiteSetting
type Db = Parameters<typeof up>[0]['db']
const db = () => (payload.db as unknown as { drizzle: Db }).drizzle
const migrate = () => up({ db: db() } as Parameters<typeof up>[0])
const wipe = async () => {
  await db().run(sql`DELETE FROM site_settings_categories`)
  await db().run(sql`DELETE FROM site_settings`)
}
/** What the admin form loads. */
const inAdmin = () => payload.findGlobal({ slug: 'site-settings', depth: 0 })
const cards = (s: Pick<SiteSetting, 'categories'>) =>
  (s.categories ?? []).map(({ title, subtitle, icon, link }) => ({ title, subtitle, icon, link }))

describe('Site settings', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    before = await inAdmin()
  })
  beforeEach(wipe)
  afterAll(async () => {
    await wipe()
    const { heroImage, categories, newsletter, socials } = before
    await payload.updateGlobal({ slug: 'site-settings', data: { heroImage, categories, newsletter, socials } })
  })

  it('shows the starting cards and Instagram link in the admin before anything is saved', async () => {
    const s = await inAdmin()
    expect(cards(s)).toEqual(defaultCategories)
    expect(s.socials?.instagram).toBe(defaultInstagram)
    expect(s.newsletter?.heading).toBe('Stay in the loop')
  })

  it('keeps the starting cards when something else is saved first', async () => {
    await payload.updateGlobal({ slug: 'site-settings', data: { newsletter: { heading: 'Join us' } } })
    const s = await inAdmin()
    expect(s.newsletter?.heading).toBe('Join us')
    expect(cards(s)).toEqual(defaultCategories)
    expect(s.socials?.instagram).toBe(defaultInstagram)
  })

  it('gives the site what was saved, including fields cleared on purpose', async () => {
    const [first, ...rest] = (await inAdmin()).categories!
    await payload.updateGlobal({
      slug: 'site-settings',
      data: { categories: [{ ...first, title: 'Secret Shows' }, ...rest.slice(1)] },
    })
    expect((await getSiteSettings()).categories.map((c) => c.title)).toEqual(['Secret Shows', 'Guest DJs', 'Pop Ups'])

    await payload.updateGlobal({
      slug: 'site-settings',
      data: { categories: [], socials: { instagram: '' }, newsletter: { heading: '', subheading: '' } },
    })
    const s = await getSiteSettings()
    expect(s.categories).toEqual([])
    expect(s.socials.instagram).toBe('')
    expect(s.newsletter).toEqual({ heading: '', subheading: '' })
  })

  describe('the migration for settings saved before the defaults were visible', () => {
    it('fills the blanks once', async () => {
      await db().run(sql`INSERT INTO site_settings (id, newsletter_heading, socials_instagram) VALUES (1, NULL, '')`)
      expect((await inAdmin()).categories).toEqual([])
      await migrate()
      await migrate()
      const s = await inAdmin()
      expect(cards(s)).toEqual(defaultCategories)
      expect(new Set(s.categories?.map((c) => c.id)).size).toBe(4)
      expect(s.socials?.instagram).toBe(defaultInstagram)
      expect(s.newsletter?.heading).toBe('Stay in the loop')
    })

    it("leaves editors' own choices alone", async () => {
      await payload.updateGlobal({
        slug: 'site-settings',
        data: {
          categories: [{ title: 'Only card', icon: 'tent', link: '/djs' }],
          socials: { instagram: 'https://instagram.com/other' },
          newsletter: { heading: 'Mine', subheading: 'Also mine' },
        },
      })
      await migrate()
      const s = await inAdmin()
      expect(s.categories?.map((c) => c.title)).toEqual(['Only card'])
      expect(s.socials?.instagram).toBe('https://instagram.com/other')
      expect(s.newsletter).toEqual({ heading: 'Mine', subheading: 'Also mine' })
    })
  })
})
