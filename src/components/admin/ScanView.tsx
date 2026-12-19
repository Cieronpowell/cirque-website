import type { AdminViewServerProps } from 'payload'
import { DefaultTemplate } from '@payloadcms/next/templates'
import { Gutter } from '@payloadcms/ui'
import { redirect } from 'next/navigation'

import { formatEventDateTime } from '@/lib/format'
import { Scanner } from './Scanner'

/** Events from a day and a half ago onwards, so a night that runs past midnight still shows. */
function recentCutoff() {
  return new Date(Date.now() - 36 * 3600_000).toISOString()
}

export async function ScanView({ initPageResult, params, searchParams }: AdminViewServerProps) {
  const { req, visibleEntities, permissions, locale } = initPageResult
  if (!req.user) redirect('/admin/login?redirect=%2Fadmin%2Fscan')

  const since = recentCutoff()
  const { docs } = await req.payload.find({
    collection: 'events',
    where: { date: { greater_than: since } },
    sort: 'date',
    limit: 20,
    depth: 0,
  })

  return (
    <DefaultTemplate
      i18n={req.i18n}
      locale={locale}
      params={params}
      payload={req.payload}
      permissions={permissions}
      searchParams={searchParams}
      user={req.user}
      visibleEntities={visibleEntities}
    >
      <Gutter>
        <h1 style={{ margin: '24px 0' }}>Door scanner</h1>
        <Scanner events={docs.map((e) => ({ id: String(e.id), label: `${e.title} · ${formatEventDateTime(e.date)}` }))} />
      </Gutter>
    </DefaultTemplate>
  )
}
