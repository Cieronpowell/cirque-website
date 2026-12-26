import type { AdminViewServerProps } from 'payload'
import { DefaultTemplate } from '@payloadcms/next/templates'
import { Gutter } from '@payloadcms/ui'
import { notFound, redirect } from 'next/navigation'

import { backupsOverview } from '@/lib/backups/overview'
import { backupStores } from '@/lib/backups/stores'
import { isFeatureOn } from '@/lib/featureFlags'
import { isAdminUser, isSuperAdmin } from '@/lib/ticketing/access'

import { BackupsBody } from './BackupsBody'

/** /admin/backups, for super admins, while Automatic backups is on. */
export async function BackupsView({ initPageResult, params, searchParams }: AdminViewServerProps) {
  const { req, visibleEntities, permissions, locale } = initPageResult
  if (!req.user) redirect('/admin/login?redirect=%2Fadmin%2Fbackups')
  // Payload doesn't check roles for custom views, so each one has to.
  if (!isAdminUser(req.user)) redirect('/door')
  if (!isSuperAdmin(req.user) || !(await isFeatureOn(req.payload, 'backups'))) notFound()

  const overview = await backupsOverview(backupStores(req.payload), new Date()).catch((err) => {
    req.payload.logger.error({ err }, 'The Backups page could not read the backups')
    return null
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
        <BackupsBody overview={overview} />
      </Gutter>
    </DefaultTemplate>
  )
}
