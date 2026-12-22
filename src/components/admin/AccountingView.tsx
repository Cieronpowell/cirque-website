import type { AdminViewServerProps } from 'payload'
import { DefaultTemplate } from '@payloadcms/next/templates'
import { Gutter } from '@payloadcms/ui'
import { redirect } from 'next/navigation'

import { isAdminUser } from '@/lib/ticketing/access'
import { accountingReport } from '@/lib/ticketing/accounting'

import { AccountsBody } from './AccountsBody'

const one = (v: unknown) => (Array.isArray(v) ? v[0] : v) as string | undefined

export async function AccountingView({ initPageResult, params, searchParams }: AdminViewServerProps) {
  const { req, visibleEntities, permissions, locale } = initPageResult
  if (!req.user) redirect('/admin/login?redirect=%2Fadmin%2Faccounting')
  // Payload doesn't check the admin role for custom views, so each one has to.
  if (!isAdminUser(req.user)) redirect('/door')

  const from = one(searchParams?.from) ?? null
  const to = one(searchParams?.to) ?? null
  const report = await accountingReport(req.payload, { from, to })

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
        <AccountsBody report={report} now={new Date()} />
      </Gutter>
    </DefaultTemplate>
  )
}
