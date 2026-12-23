import type { Endpoint } from 'payload'

import { csvCell } from '../csv'
import { isFeatureOn } from '../featureFlags'
import { isAdminUser } from '../ticketing/access'
import { dayIn } from '../ticketing/accounting'
import { unsubscribeUrl } from './unsubscribe'

const row = (cells: unknown[]) => cells.map(csvCell).join(',')

/** Rows that start with an email. A plain address is written as it is, or +jo@example.com would get csvCell's apostrophe. */
const toCsv = (header: string[], people: Array<[email: string, ...rest: unknown[]]>) =>
  [
    row(header),
    ...people.map(([email, ...rest]) => `${/^[\w.+-]+@[\w.-]+$/.test(email) ? email : csvCell(email)},${row(rest)}`),
  ].join('\n') + '\n'

/** An admin-only CSV of signups: the people on the mailing list, or the ones who have left it. */
const exportOf = (list: 'subscribed' | 'unsubscribed'): Endpoint => ({
  path: `/newsletter/${list}.csv`,
  method: 'get',
  handler: async (req) => {
    if (!req.user) return Response.json({ ok: false, error: 'Please log in.' }, { status: 401 })
    if (!isAdminUser(req.user)) return Response.json({ ok: false, error: 'Admins only.' }, { status: 403 })
    if (!(await isFeatureOn(req.payload, 'newsletterExport')))
      return Response.json({ ok: false, error: 'The newsletter export is switched off.' }, { status: 403 })

    const { docs } = await req.payload.find({
      collection: 'subscribers',
      where: { unsubscribedAt: { exists: list === 'unsubscribed' } },
      sort: 'createdAt',
      pagination: false,
      depth: 0,
      overrideAccess: true,
    })
    const day = (date: string) => dayIn(new Date(date))
    const csv =
      list === 'subscribed'
        ? toCsv(
            ['Email', 'Name', 'Signed up', 'Unsubscribe link'],
            await Promise.all(docs.map(async (s) => [s.email, s.name, day(s.createdAt), await unsubscribeUrl(s)] as [string, ...unknown[]])),
          )
        : toCsv(['Email', 'Name', 'Unsubscribed'], docs.map((s) => [s.email, s.name, day(s.unsubscribedAt!)]))

    return new Response(csv, {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="cirque-newsletter-${list}.csv"`,
        'cache-control': 'private, no-store',
      },
    })
  },
})

export const newsletterEndpoints: Endpoint[] = [exportOf('subscribed'), exportOf('unsubscribed')]
