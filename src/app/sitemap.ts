import type { MetadataRoute } from 'next'
import { notFound } from 'next/navigation'

import { getSitemapPages, legalPagesOn, sitemapOn } from '@/lib/data'
import { siteUrl } from '@/lib/ticketing/env'

export const dynamic = 'force-dynamic'

/** Pages that are always there. Add new public pages here; leave out carts, orders and team areas. */
const PAGES = ['/', '/events', '/djs', '/about', '/gallery', '/merch', '/signup']

/** Only there while the privacy and terms pages are switched on. */
const LEGAL_PAGES = ['/privacy', '/terms']

/** Tells search engines about every page, so a new event is found sooner. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!(await sitemapOn())) notFound()
  const url = (path: string) => new URL(path, siteUrl()).href
  return [
    ...[...PAGES, ...((await legalPagesOn()) ? LEGAL_PAGES : [])].map((path) => ({ url: url(path) })),
    ...(await getSitemapPages()).map(({ path, updatedAt }) => ({ url: url(path), lastModified: updatedAt })),
  ]
}
