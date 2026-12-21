import Link from 'next/link'

import type { Venue } from '@/payload-types'
import { mapLinkOf } from '@/lib/venues'
import { ArrowIcon } from './Icons'

/**
 * Where it is: venue name (linked to its page unless `linkName` is false), address, city and a
 * map link. Never shows team notes.
 */
export function VenueDetails({ venue, linkName = true }: { venue: Venue; linkName?: boolean }) {
  const map = mapLinkOf(venue)
  const lines = [venue.address, venue.city].map((s) => s?.trim()).filter(Boolean)
  return (
    <section aria-label="Venue" data-testid="venue-details" className="rounded-lg border-2 border-ink/15 bg-cream/60 p-5">
      <p className="tracked text-xs text-sepia">Venue</p>
      {linkName && venue.slug ? (
        <Link href={`/venues/${venue.slug}`} className="font-display text-2xl text-circus hover:underline">
          {venue.name}
        </Link>
      ) : (
        <p className="font-display text-2xl text-circus">{venue.name}</p>
      )}
      {lines.length > 0 && (
        <address className="mt-1 not-italic">
          {lines.map((l) => (
            <span key={l} className="block">
              {l}
            </span>
          ))}
        </address>
      )}
      {map && (
        <a
          href={map}
          target="_blank"
          rel="noopener noreferrer"
          className="tracked mt-3 inline-flex items-center gap-2 text-xs font-bold text-ink underline hover:text-circus"
        >
          Get directions <ArrowIcon className="h-4 w-4" />
        </a>
      )}
    </section>
  )
}
