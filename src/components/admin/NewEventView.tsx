import type { AdminViewServerProps } from 'payload'
import { DefaultTemplate } from '@payloadcms/next/templates'
import { Gutter } from '@payloadcms/ui'
import Link from 'next/link'
import { redirect } from 'next/navigation'

import { loadNewEventOptions } from '@/lib/admin/newEventOptions'
import { isAdminUser } from '@/lib/ticketing/access'
import { EventWizard } from './EventWizard'

/** /admin/new-event: the guided way to add an event. */
export async function NewEventView({ initPageResult, params, searchParams }: AdminViewServerProps) {
  const { req, visibleEntities, permissions, locale } = initPageResult
  if (!req.user) redirect('/admin/login?redirect=%2Fadmin%2Fnew-event')
  if (!isAdminUser(req.user)) redirect('/door')
  const options = await loadNewEventOptions(req.payload)
  // ?venue=ID from a venue's "Add an event here"; ignored unless it's a venue we know.
  const asked = Number(Array.isArray(searchParams?.venue) ? searchParams.venue[0] : searchParams?.venue)
  const initialVenueId = options.venues.some((v) => v.id === asked) ? asked : null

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
        <main className="cirque-wizard-page">
          <Link href="/admin" className="cirque-muted">
            Back to home
          </Link>
          <h1>Add an event</h1>
          <EventWizard djs={options.djs} venues={options.venues} initialVenueId={initialVenueId} />
          <p className="cirque-muted">
            Prefer the full form? <Link href="/admin/collections/events/create">Open the event form</Link>.
          </p>
        </main>
      </Gutter>
    </DefaultTemplate>
  )
}
