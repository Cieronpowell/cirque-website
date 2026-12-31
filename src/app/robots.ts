import type { MetadataRoute } from 'next'

import { sitemapOn } from '@/lib/data'
import { siteUrl } from '@/lib/ticketing/env'

// The sitemap line follows a feature switch, so this can't be made once at build time.
export const dynamic = 'force-dynamic'

/** Keeps the team's areas and fans' ticket, stamp card, merch order and unsubscribe pages, and crew run sheets, out of search engines; photos stay findable. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  return {
    rules: { userAgent: '*', allow: ['/', '/api/media/file/'], disallow: ['/admin', '/door', '/tickets/', '/stamps/', '/crew/', '/merch/order/', '/unsubscribe/', '/run/', '/api/'] },
    ...((await sitemapOn()) && { sitemap: `${siteUrl()}/sitemap.xml` }),
  }
}
