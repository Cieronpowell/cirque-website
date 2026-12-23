// @vitest-environment node
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import robots from '@/app/robots'
import sitemap from '@/app/sitemap'
import config from '@/payload.config'
import type { FeatureKey } from '@/lib/featureFlags'

let payload: Payload
const tag = `int-sitemap-${Date.now()}`
const site = 'https://cirque.test'

const switchFeatures = (enabled: FeatureKey[]) => payload.updateGlobal({ slug: 'feature-flags', data: { enabled } })

describe('sitemap', () => {
  beforeAll(async () => {
    vi.stubEnv('SITE_URL', site)
    payload = await getPayload({ config: await config })
    const event = { date: new Date(Date.now() + 36e5).toISOString(), category: 'events' as const }
    await payload.create({ collection: 'events', data: { ...event, title: `${tag} open`, _status: 'published' } })
    await payload.create({ collection: 'events', data: { ...event, title: `${tag} old`, date: '2020-01-01T00:00:00.000Z', _status: 'published' } })
    await payload.create({ collection: 'events', data: { ...event, title: `${tag} secret`, _status: 'draft' }, draft: true })
    await payload.create({ collection: 'djs', data: { name: `${tag} dj` } })
    await payload.create({ collection: 'venues', data: { name: `${tag} venue` } })
  })
  afterAll(async () => {
    await switchFeatures([])
    await payload.delete({ collection: 'events', where: { title: { contains: tag } } })
    await payload.delete({ collection: 'djs', where: { name: { contains: tag } } })
    await payload.delete({ collection: 'venues', where: { name: { contains: tag } } })
    vi.unstubAllEnvs()
  })

  it('does not exist, and is not announced, while the feature is off', async () => {
    await switchFeatures([])
    await expect(sitemap()).rejects.toMatchObject({ digest: expect.stringContaining('404') })
    expect(await robots()).not.toHaveProperty('sitemap')
  })

  it('lists published events, past ones too, with DJs and venues, but no drafts', async () => {
    await switchFeatures(['sitemap'])
    const pages = await sitemap()
    const mine = pages.filter((p) => p.url.includes(tag))
    expect(mine.map((p) => p.url).sort()).toEqual([
      `${site}/djs/${tag}-dj`,
      `${site}/events/${tag}-old`,
      `${site}/events/${tag}-open`,
      `${site}/venues/${tag}-venue`,
    ])
    for (const p of mine) expect(Date.parse(String(p.lastModified))).toBeGreaterThan(Date.now() - 600_000)
    expect(pages[0].url).toBe(`${site}/`)
    expect((await robots()).sitemap).toBe(`${site}/sitemap.xml`)
  })

  it('has the privacy and terms pages only while they are switched on', async () => {
    const legal = async () => (await sitemap()).map((p) => p.url).filter((url) => /\/(privacy|terms)$/.test(url))
    await switchFeatures(['sitemap'])
    expect(await legal()).toEqual([])
    await switchFeatures(['sitemap', 'legalPages'])
    expect(await legal()).toEqual([`${site}/privacy`, `${site}/terms`])
  })
})
