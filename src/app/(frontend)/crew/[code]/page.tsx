import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { cache } from 'react'

import { RewardLine } from '@/components/crews/CrewPanel'
import { Pyramid } from '@/components/crews/Pyramid'
import { EventStub } from '@/components/EventStub'
import { PageHero } from '@/components/PageHero'
import Link from '@/components/SiteLink'
import { crewNames } from '@/lib/crews/pyramid'
import { crewHeads, findCrew } from '@/lib/crews/service'
import { getClient, linkPreviewsOn } from '@/lib/data'
import { hasEnded } from '@/lib/eventQueries'
import { eventPreviewText, pagePreview } from '@/lib/linkPreview'
import { getTicketingSettings } from '@/lib/ticketing/service'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ code: string }> }

const loadCrew = cache(async (code: string) => findCrew(await getClient(), code))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params
  const crew = await loadCrew(code)
  if (!crew) return { title: 'Page not found' }
  const title = `${crew.name} is going to ${crew.event.title}`
  return {
    title,
    // The link is for friends, not for search engines.
    robots: { index: false },
    ...((await linkPreviewsOn()) && pagePreview({ title, description: eventPreviewText(crew.event), path: `/crew/${code}`, image: crew.event.image })),
  }
}

/** Where a crew's link goes: who's in, and the way to join them. */
export default async function CrewPage({ params }: Props) {
  const crew = await loadCrew((await params).code)
  if (!crew) notFound()
  const payload = await getClient()
  const [heads, settings] = await Promise.all([crewHeads(payload, crew.id), getTicketingSettings(payload)])
  const names = crewNames(heads)
  const over = hasEnded(crew.event)
  return (
    <>
      <PageHero kicker="You're invited" title={crew.name} intro={names ? `${heads.length} in: ${names}` : `${heads.length} in so far`} />
      <section className="relative z-10 bg-ink px-4 pb-20 pt-8 md:px-6">
        <div className="mx-auto max-w-xl space-y-6">
          <Pyramid count={heads.length} className="mx-auto w-full max-w-56 text-cream md:max-w-80" />
          <div className="text-center text-lg empty:hidden">
            <RewardLine reward={over ? null : settings.crewReward} count={heads.length} />
          </div>
          {over ? (
            <p className="text-center">This event has finished.</p>
          ) : (
            <Link
              href={`/events/${crew.event.slug}?crew=${crew.code}#tickets`}
              className="tracked block bg-circus px-6 py-4 text-center font-bold text-cream hover:bg-flare"
            >
              Get on the pyramid
            </Link>
          )}
          <h2 className="tracked pt-4 text-center text-xs font-bold text-dust">{over ? 'Where they went' : "Where you're going"}</h2>
          <EventStub event={crew.event} past={over} />
        </div>
      </section>
    </>
  )
}
