import Link from 'next/link'

import { EventStub } from '@/components/EventStub'
import { MarqueeSign } from '@/components/MarqueeSign'
import { PageHero } from '@/components/PageHero'
import { EVENT_CATEGORIES } from '@/collections/Events'
import type { Event } from '@/payload-types'
import { getPastEvents, getUpcomingEvents } from '@/lib/data'
import { groupByMonth } from '@/lib/eventDisplay'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Events' }

type Category = Event['category']
const isCategory = (v: unknown): v is Category =>
  EVENT_CATEGORIES.some((c) => c.value === v)

export default async function EventsPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>
}) {
  const { category: raw } = await searchParams
  const category = isCategory(raw) ? raw : undefined
  const [upcoming, past] = await Promise.all([getUpcomingEvents({ category }), getPastEvents()])

  return (
    <>
      <PageHero title="Events" kicker="Whistler, BC" intro="Club nights, the summer series, guest DJs and pop-ups." />
      <section className="px-5 pb-16 pt-6 md:px-6 md:pb-24 md:pt-10">
        <div className="mx-auto max-w-6xl">
          <nav aria-label="Filter events" className="-mx-5 overflow-x-auto px-5 md:mx-0 md:px-0">
            <ul className="flex w-max gap-2 md:w-auto md:flex-wrap md:justify-center md:gap-3">
              <FilterChip href="/events" active={!category} label="All" />
              {EVENT_CATEGORIES.map((c) => (
                <FilterChip key={c.value} href={`/events?category=${c.value}`} active={category === c.value} label={c.label} />
              ))}
            </ul>
          </nav>

          <h2 className="sr-only">Upcoming</h2>
          {upcoming.length ? (
            groupByMonth(upcoming).map((g) => (
              <section key={g.label} aria-label={g.label} className="mt-8 md:mt-12">
                <div className="flex items-baseline gap-4">
                  <h3 className="rough font-display text-3xl text-ember md:text-4xl">{g.label.split(' ')[0]}</h3>
                  <span aria-hidden className="flex-1 border-t border-dashed border-cream/30" />
                  <span className="tracked text-[10px] text-dust md:text-xs">
                    {g.events.length} {g.events.length === 1 ? 'show' : 'shows'}
                  </span>
                </div>
                <div className="mt-4 grid gap-3 md:mt-5 md:gap-4">
                  {g.events.map((e) => (
                    <EventStub key={e.id} event={e} headingLevel={4} />
                  ))}
                </div>
              </section>
            ))
          ) : (
            <p className="mt-10 text-center text-dust">Nothing on the calendar here yet. Check back soon.</p>
          )}

          <MarqueeSign bulbs={12} className="mx-auto mt-14 max-w-xl px-5 pb-6 pt-7 md:mt-20">
            <p className="font-display text-2xl text-cream md:text-3xl">Never miss a show</p>
            <p className="mt-2 text-sm text-dust">Presale links land in your inbox first.</p>
            <Link href="/signup" className="tracked mt-4 inline-block bg-circus px-6 py-3 text-xs font-bold text-cream hover:bg-ember">
              Sign up →
            </Link>
          </MarqueeSign>

          {past.length > 0 && !category && (
            <section aria-labelledby="past-heading" className="mt-16 md:mt-20">
              <h2 id="past-heading" className="rough font-display text-3xl text-dust md:text-4xl">Past shows</h2>
              <div className="mt-5 grid gap-3 opacity-60 md:gap-4">
                {past.map((e) => (
                  <EventStub key={e.id} event={e} past />
                ))}
              </div>
            </section>
          )}
        </div>
      </section>
    </>
  )
}

function FilterChip({ href, active, label }: { href: string; active: boolean; label: string }) {
  return (
    <li>
      <Link
        href={href}
        aria-current={active ? 'page' : undefined}
        className={`tracked block whitespace-nowrap rounded-full border-2 px-4 py-2.5 text-xs font-bold ${
          active ? 'border-circus bg-circus text-cream' : 'border-cream/35 text-cream hover:border-ember'
        }`}
      >
        {label}
      </Link>
    </li>
  )
}
