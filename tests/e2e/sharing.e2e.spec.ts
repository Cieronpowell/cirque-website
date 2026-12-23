import { expect, test, type APIRequestContext } from '@playwright/test'
import { getPayload } from 'payload'
import sharp from 'sharp'

import config from '../../src/payload.config.js'
import { cleanupContent, seedContent } from '../helpers/seedContent'
import { switchFeatures } from '../helpers/seedTickets'

/** What WhatsApp calls itself when it fetches a link. It reads the page without running it. */
const asWhatsApp = { 'User-Agent': 'WhatsApp/2.23.20.0' }

/** The preview tags in the head of a page, by name. */
async function previewOf(request: APIRequestContext, path: string) {
  const html = await (await request.get(path, { headers: asWhatsApp })).text()
  const head = html.slice(0, html.indexOf('</head>'))
  const tags = [...head.matchAll(/<meta (?:property|name)="((?:og|twitter):[^"]+)" content="([^"]*)"/g)]
  return Object.fromEntries(tags.map(([, name, content]) => [name, content.replaceAll('&amp;', '&')]))
}

test.describe('Shared links and search engines', () => {
  test.beforeAll(async () => {
    await seedContent()
    const payload = await getPayload({ config })
    const data = await sharp({ create: { width: 1000, height: 1250, channels: 3, background: '#833' } }).jpeg().toBuffer()
    const poster = await payload.create({
      collection: 'media',
      data: { alt: 'E2E poster' },
      file: { data, mimetype: 'image/jpeg', name: `e2e-poster-${Date.now()}.jpg`, size: data.length },
    })
    await payload.update({ collection: 'events', where: { slug: { equals: 'e2e-club-night' } }, data: { image: poster.id } })
  })
  test.afterAll(async () => {
    await switchFeatures([])
    await cleanupContent()
  })

  test('are as they were while the features are off', async ({ request }) => {
    await switchFeatures([])
    expect(await previewOf(request, '/events/e2e-club-night')).toEqual({})
    expect(await previewOf(request, '/')).toEqual({})
    expect((await request.get('/sitemap.xml')).status()).toBe(404)
    expect(await (await request.get('/robots.txt')).text()).not.toContain('Sitemap:')
  })

  test('an event link shows its poster, date and place', async ({ request }) => {
    await switchFeatures(['linkPreviews'])
    const tags = await previewOf(request, '/events/e2e-club-night')
    expect(tags).toMatchObject({
      'og:title': 'E2E Club Night',
      'og:site_name': 'The Cirque Whistler',
      'og:image:width': '1000',
      'og:image:height': '1250',
      'twitter:card': 'summary_large_image',
    })
    expect(tags['og:url']).toMatch(/^http.*\/events\/e2e-club-night$/)
    expect(tags['og:description']).toContain('E2E The GLC • Whistler, BC')
    expect(tags['og:image']).toMatch(/^http.*\/api\/media\/file\/e2e-poster-/)
    const image = await request.get(tags['og:image'], { headers: asWhatsApp })
    expect(image.status()).toBe(200)
    expect(image.headers()['content-type']).toBe('image/jpeg')
  })

  test('pages without a photo show the Cirque sign and their own title', async ({ request }) => {
    await switchFeatures(['linkPreviews'])
    for (const [path, title] of [
      ['/', 'The Cirque Whistler'],
      ['/events', 'Events · The Cirque Whistler'],
      ['/events/e2e-festival', 'E2E Festival'],
      ['/djs/e2e-tightrope', 'E2E Tightrope'],
      ['/venues/e2e-glc', 'E2E The GLC'],
    ]) {
      const tags = await previewOf(request, path)
      expect(tags['og:title'], path).toBe(title)
      expect(tags['og:image'], path).toMatch(/^http.*\/link-preview\.jpg$/)
      expect(tags['og:description'], path).toBeTruthy()
    }
    const sign = await request.get('/link-preview.jpg')
    expect(sign.headers()['content-type']).toBe('image/jpeg')
    // WhatsApp ignores anything over 600 KB.
    expect((await sign.body()).length).toBeLessThan(600_000)
  })

  test('the sitemap lists pages that open, and no drafts', async ({ request }) => {
    await switchFeatures(['sitemap', 'legalPages'])
    const robots = await (await request.get('/robots.txt')).text()
    const address = /^Sitemap: (.+)$/m.exec(robots)![1]
    const res = await request.get(address)
    expect(res.headers()['content-type']).toContain('xml')
    const pages = [...(await res.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname)
    expect(pages).toEqual(expect.arrayContaining(['/', '/privacy', '/terms', '/events/e2e-club-night', '/events/e2e-past-show', '/djs/e2e-tightrope', '/venues/e2e-glc']))
    expect(pages.join()).not.toContain('secret-draft')
    for (const path of pages.filter((p) => p.split('/').length === 2 || p.includes('e2e-'))) {
      expect((await request.get(path)).status(), path).toBe(200)
    }
  })
})
