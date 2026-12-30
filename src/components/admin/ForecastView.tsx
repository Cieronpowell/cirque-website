import type { DocumentViewServerProps } from 'payload'
import { Gutter } from '@payloadcms/ui'

import { Forecast } from '@/components/plan/Forecast'
import { isFeatureOn } from '@/lib/featureFlags'
import { loadForecast } from '@/lib/plan/store'
import { isAdminUser } from '@/lib/ticketing/access'

/** The event's Forecast tab. Payload doesn't check who opens a custom view, so this does. */
export async function ForecastView({ doc, initPageResult }: DocumentViewServerProps) {
  const { payload, user } = initPageResult.req
  if (!isAdminUser(user) || !(await isFeatureOn(payload, 'moneyForecast'))) return <Gutter><p className="cirque-muted">The money forecast is switched off.</p></Gutter>
  const data = doc?.id ? await loadForecast(payload, doc.id) : null
  return <Gutter>{data ? <Forecast data={data} /> : <p className="cirque-muted">Save the event first, then work out its money here.</p>}</Gutter>
}
