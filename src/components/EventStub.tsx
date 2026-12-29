import Link from '@/components/SiteLink'

import type { Event } from '@/payload-types'
import { populated } from '@/lib/djs'
import { categoryLabel, eventDateParts } from '@/lib/format'
import { placeOf } from '@/lib/venues'

/** Names on an event's bill: linked DJs first, then name-only artists. */
export function lineupNames(event: Pick<Event, 'djs' | 'lineup'>) {
  return [...populated(event.djs).map((d) => d.name), ...(event.lineup ?? []).map((l) => l.name)].filter(Boolean)
}

/** Whether an event sells tickets, on our site or elsewhere. */
export function sellsTickets(event: Pick<Event, 'ticketUrl' | 'ticketTiers'>) {
  return Boolean(event.ticketUrl) || (event.ticketTiers?.docs?.length ?? 0) > 0
}

/**
 * An event printed as a ticket stub (design 1b): a red date stub on the left, the details in
 * the middle and the call to action on the right (under the details on phones).
 */
export function EventStub({
  event,
  past = false,
  headingLevel = 3,
}: {
  event: Event
  past?: boolean
  /** Heading level of the title, so it nests under the section it sits in. */
  headingLevel?: 3 | 4
}) {
  const Heading = headingLevel === 4 ? 'h4' : 'h3'
  const d = eventDateParts(event.date)
  const names = lineupNames(event)
  const cta = past ? 'Details' : sellsTickets(event) ? 'Tickets' : 'Details'
  const { name: venueName, city } = placeOf(event)
  const where = venueName || city
  return (
    <Link
      href={`/events/${event.slug}`}
      data-testid="event-card"
      data-past={past || undefined}
      className={`stub group grid grid-cols-[78px_minmax(0,1fr)] ${past ? 'bg-dust' : 'bg-cream'} text-stub-ink transition-transform duration-200 hover:-translate-y-1 hover:-rotate-[0.5deg] md:grid-cols-[110px_minmax(0,1fr)_170px]`}
    >
      <span className={`flex flex-col items-center justify-center border-r-2 border-dashed border-cream py-4 text-cream ${past ? 'bg-sepia' : 'bg-circus'}`}>
        <span className="text-xs tracking-[0.3em]">{d.weekday}</span>
        <span className="font-display text-3xl leading-none md:text-4xl">{d.day}</span>
        <span className="text-xs tracking-[0.3em]">{d.month}</span>
      </span>
      <span className="min-w-0 px-4 py-4 md:px-7 md:py-5">
        <span className={`tracked block text-xs font-bold ${past ? 'text-sepia' : 'text-circus'}`}>
          {categoryLabel(event.category)}
          {where ? ` · ${where}` : ''}
        </span>
        <Heading className="mt-1 font-display text-2xl leading-tight md:text-3xl">{event.title}</Heading>
        {names.length > 0 && <span className="mt-1 block text-sm leading-snug">{names.join(' · ')}</span>}
        <span className="tracked mt-3 flex justify-end border-t border-dashed border-stub-ink/35 pt-2 text-xs font-bold md:hidden">
          {cta} →
        </span>
      </span>
      <span className="tracked hidden items-center justify-center border-l border-dashed border-stub-ink/35 text-sm font-bold md:flex">
        {cta} →
      </span>
    </Link>
  )
}
