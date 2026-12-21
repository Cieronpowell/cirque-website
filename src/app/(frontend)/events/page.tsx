import Link from 'next/link'

import { EventCard } from '@/components/EventCard'
import { PageHero } from '@/components/PageHero'
import { EVENT_CATEGORIES } from '@/collections/Events'
import type { Event } from '@/payload-types'
import { getPastEvents, getUpcomingEvents } from '@/lib/data'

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
      <section className="paper px-6 pb-20 pt-16">
        <div className="mx-auto max-w-6xl">
          <nav aria-label="Filter events" className="mb-8 flex flex-wrap gap-3">
            <FilterChip href="/events" active={!category} label="All" />
            {EVENT_CATEGORIES.map((c) => (
              <FilterChip
                key={c.value}
                href={`/events?category=${c.value}`}
                active={category === c.value}
                label={c.label}
              />
            ))}
          </nav>

          <h2 className="mb-5 font-display text-3xl text-circus">Upcoming</h2>
          {upcoming.length ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {upcoming.map((e) => (
                <EventCard key={e.id} event={e} />
              ))}
            </div>
          ) : (
            <p className="text-sepia">Nothing on the calendar here yet. Check back soon.</p>
          )}

          {past.length > 0 && !category && (
            <>
              <h2 className="mb-5 mt-16 font-display text-3xl text-sepia">Past shows</h2>
              <div className="grid gap-5 opacity-80 sm:grid-cols-2 lg:grid-cols-3">
                {past.map((e) => (
                  <EventCard key={e.id} event={e} />
                ))}
              </div>
            </>
          )}
        </div>
      </section>
    </>
  )
}

function FilterChip({ href, active, label }: { href: string; active: boolean; label: string }) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`tracked rounded-full border-2 border-circus px-4 py-1.5 text-xs font-bold ${
        active ? 'bg-circus text-cream' : 'text-circus hover:bg-circus/10'
      }`}
    >
      {label}
    </Link>
  )
}
