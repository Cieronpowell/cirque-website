import type { MetadataRoute } from 'next'

/** Keeps the team's areas and fans' ticket pages out of search engines; photos stay findable. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: ['/', '/api/media/file/'], disallow: ['/admin', '/door', '/tickets/', '/api/'] } }
}
