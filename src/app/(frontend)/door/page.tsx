import { headers } from 'next/headers'

import { PageHero } from '@/components/PageHero'
import { DoorLogin, DoorLogout } from '@/components/tickets/DoorLogin'
import { Scanner } from '@/components/tickets/Scanner'
import { getClient } from '@/lib/data'
import { formatEventDateTime } from '@/lib/format'
import { pickDoorEvent } from '@/lib/ticketing/door'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Door', robots: { index: false } }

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
      <>
        <PageHero title="Door" intro="Staff only. Log in to scan tickets." />
        <section className="paper px-6 pb-20 pt-12">
          <DoorLogin />
        </section>
      </>
    )
  }

  const { docs } = await payload.find({
    collection: 'events',
    where: { and: [{ date: { greater_than: recentCutoff() } }, { _status: { equals: 'published' } }] },
    sort: 'date',
    limit: 20,
    depth: 0,
    overrideAccess: true,
  })
  const tonight = pickDoorEvent(docs)

  return (
    <>
      <PageHero title="Door" />
      <section className="paper px-4 pb-20 pt-8">
        <div className="mx-auto mb-4 flex max-w-xl items-center justify-between text-sm">
          <span>Logged in as {user.email}</span>
          <DoorLogout />
        </div>
        <Scanner
          events={docs.map((e) => ({ id: String(e.id), label: `${e.title} · ${formatEventDateTime(e.date)}` }))}
          defaultEventId={tonight ? String(tonight.id) : undefined}
        />
      </section>
    </>
  )
}
