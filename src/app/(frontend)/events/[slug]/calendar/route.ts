import { calendarFile } from '@/lib/calendar'
import { getClient, getEventBySlug } from '@/lib/data'
import { isFeatureOn } from '@/lib/featureFlags'
import { siteUrl } from '@/lib/ticketing/env'

export const dynamic = 'force-dynamic'

/** An event as a calendar file. iPhones offer to add it straight away; computers download it. */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const event = (await isFeatureOn(await getClient(), 'addToCalendar')) ? await getEventBySlug(slug) : null
  if (!event) return new Response('Not found', { status: 404 })
  return new Response(calendarFile(siteUrl(), event), {
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      'content-disposition': `inline; filename="${slug.replace(/[^a-z0-9-]/gi, '')}.ics"`,
      // Always fresh, so adding it again picks up a changed time or venue.
      'cache-control': 'no-store',
    },
  })
}
