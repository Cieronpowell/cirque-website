import { notFound, redirect } from 'next/navigation'

import { getClient } from '@/lib/data'
import { tonightPath } from '@/lib/plan/tonightStore'

export const dynamic = 'force-dynamic'

/** One address for a poster or QR code at the venue: it opens whichever event is on. */
export default async function TonightPage() {
  const path = await tonightPath(await getClient())
  if (path === undefined) notFound()
  redirect(path ?? '/events')
}
