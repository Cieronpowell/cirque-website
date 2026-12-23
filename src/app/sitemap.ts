import type { MetadataRoute } from 'next'
import { notFound } from 'next/navigation'

import { getSitemapPages, sitemapOn } from '@/lib/data'
import { siteUrl } from '@/lib/ticketing/env'

export const dynamic = 'force-dynamic'

/** Pages that are always there. Add new public pages here; leave out carts, orders and team areas. */
const PAGES = ['/', '/events', '/djs', '/about', '/gallery', '/merch', '/signup']

/** Tells search engines about every page, so a new event is found sooner. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!(await sitemapOn())) notFound()
  const url = (path: string) => new URL(path, siteUrl()).href
  return [
    ...PAGES.map((path) => ({ url: url(path) })),
    ...(await getSitemapPages()).map(({ path, updatedAt }) => ({ url: url(path), lastModified: updatedAt })),
  ]
}
