import { notFound } from 'next/navigation'

import { CrewSheetPage } from '@/components/plan/CrewSheetPage'
import { getClient } from '@/lib/data'
import { formatEventDateTime } from '@/lib/format'
import { loadCrewSheet } from '@/lib/plan/store'

export const dynamic = 'force-dynamic'

/** The run sheet behind a crew link. Anyone with the link can read it, so it only loads what crewSheet allows. */
export default async function RunPage({ params }: { params: Promise<{ key: string }> }) {
  const sheet = await loadCrewSheet(await getClient(), (await params).key)
  if (!sheet) notFound()
  const { night, items } = sheet
  return (
    <div className="mx-auto max-w-xl px-4 pb-16 pt-6">
      <h1 className="text-3xl font-bold">{night.title}</h1>
      <p className="mb-6 mt-1 text-lg text-neutral-300">{[formatEventDateTime(night.date), night.where].filter(Boolean).join(' · ')}</p>
      <CrewSheetPage date={night.date} clock={night.clock} items={items} />
    </div>
  )
}
