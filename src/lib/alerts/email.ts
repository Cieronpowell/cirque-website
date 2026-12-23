import type { Alert } from '@/payload-types'

/** How many problems one email spells out. The rest are counted. */
export const MAX_IN_EMAIL = 20

/** The email about one or more problems. Plain text: it has to arrive and be read, nothing else. */
export function alertEmail(siteUrl: string, alerts: Array<Pick<Alert, 'title' | 'detail' | 'link'>>) {
  const shown = alerts.slice(0, MAX_IN_EMAIL)
  const more = alerts.length - shown.length
  return {
    subject: alerts.length === 1 ? `Site problem: ${alerts[0].title}` : `${alerts.length} problems on the Cirque site`,
    text: [
      ...shown.flatMap((a) => [a.title, ...(a.detail ? [a.detail] : []), ...(a.link ? [`${siteUrl}${a.link}`] : []), '']),
      ...(more > 0 ? [`And ${more} more.`, ''] : []),
      `Every open problem: ${siteUrl}/admin/collections/alerts`,
      'Mark each one as fixed there once it is sorted.',
    ].join('\n'),
  }
}
