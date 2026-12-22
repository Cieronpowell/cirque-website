import { headers } from 'next/headers'

import { InstallTip } from '@/components/tickets/DoorApp'
import { DoorLogin, DoorLogout } from '@/components/tickets/DoorLogin'
import { Scanner } from '@/components/tickets/Scanner'
import { StayLoggedIn } from '@/components/tickets/StayLoggedIn'
import { getClient } from '@/lib/data'
import { isFeatureOn } from '@/lib/featureFlags'
import { formatEventDateTime } from '@/lib/format'
import { pickDoorEvent } from '@/lib/ticketing/door'

export const dynamic = 'force-dynamic'

/** Events from a day and a half ago onwards, so a night that runs past midnight still shows. */
function recentCutoff() {
  return new Date(Date.now() - 36 * 3600_000).toISOString()
}

/** Ticket scanner for door staff phones. Works for admin and door-staff logins. */
export default async function DoorPage() {
  const payload = await getClient()
  const { user } = await payload.auth({ headers: await headers() })

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-5 pb-16 pt-10">
        <h1 className="text-3xl font-bold">Door</h1>
        <p className="mb-8 mt-1 text-lg text-neutral-300">Staff only. Log in to scan tickets.</p>
        <DoorLogin />
        <InstallTip />
      </div>
    )
  }

  const { docs } = await payload.find({
    collection: 'events',
    joins: false,
    where: { and: [{ date: { greater_than: recentCutoff() } }, { _status: { equals: 'published' } }] },
    sort: 'date',
    limit: 20,
    depth: 0,
    overrideAccess: true,
  })
  const tonight = pickDoorEvent(docs)
  const lookup = await isFeatureOn(payload, 'doorLookup')
  const guestList = await isFeatureOn(payload, 'guestList')

  return (
    <div className="mx-auto max-w-xl px-4 pb-16 pt-4">
      <header className="mb-4 flex items-center justify-between gap-4 text-sm text-neutral-400">
        <h1 className="text-xl font-bold text-white">Door</h1>
        <span className="min-w-0 flex-1 truncate">Logged in as {user.email}</span>
        <DoorLogout />
      </header>
      <StayLoggedIn />
      <Scanner
        lookup={lookup}
        guestList={guestList}
        events={docs.map((e) => ({ id: String(e.id), label: `${e.title} · ${formatEventDateTime(e.date)}` }))}
        defaultEventId={tonight ? String(tonight.id) : undefined}
      />
      <InstallTip />
    </div>
  )
}
