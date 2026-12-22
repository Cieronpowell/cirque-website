import Link from 'next/link'

import { eventDateParts } from '@/lib/format'
import { formatCents } from '@/lib/ticketing/money'
import { mapLinkOf } from '@/lib/venues'
import { STAGE_LABEL, type EventStage } from '@/lib/admin/eventOverview'
import { ContactsCard } from './ContactsCard'
import type { Contact } from '@/payload-types'
import type { VenueNight, VenueOverview as Data } from '@/lib/admin/venueOverview'

const SHORT_STAGE: Record<EventStage, string> = {
  draft: 'Draft',
  'on-sale': 'On sale',
  listed: 'Listed',
  ended: 'Ended',
}

const dayMonth = (iso: string) => {
  const p = eventDateParts(iso)
  return `${p.day} ${p.month}`
}

/** Body of the venue Overview tab. */
export function VenueOverviewBody({ data, contacts = null }: { data: Data; contacts?: Contact[] | null }) {
  const { venue, nights, stats } = data
  const map = mapLinkOf(venue)
  const notes = venue.teamNotes
  const where = [venue.address, venue.city].filter((s) => s?.trim()).join(', ')
  const line = [where, venue.capacity ? `Holds ${venue.capacity}` : null]
    .filter(Boolean)
    .join(' · ')
  return (
    <main className="cirque-overview" data-testid="venue-overview">
      {line && <p className="cirque-overview__when">{line}</p>}
      <div className="cirque-overview__actions">
        <Link className="cirque-button" href={`/admin/new-event?venue=${venue.id}`}>
          + Add an event here
        </Link>
        <Link
          className="cirque-button cirque-button--ghost"
          href={`/admin/collections/venues/${venue.id}`}
        >
          Edit venue
        </Link>
        {venue.slug && (
          <a
            className="cirque-button cirque-button--ghost"
            href={`/venues/${venue.slug}`}
            target="_blank"
            rel="noreferrer"
          >
            View on website
          </a>
        )}
        {map && (
          <a
            className="cirque-button cirque-button--ghost"
            href={map}
            target="_blank"
            rel="noreferrer"
          >
            Map
          </a>
        )}
      </div>

      <div className="cirque-stats">
        <Stat
          label="Our nights here"
          value={String(stats.nights)}
          note={`${stats.played} played`}
        />
        <Stat
          label="Next night"
          value={stats.next ? dayMonth(stats.next.date) : 'None booked'}
          note={stats.next ? stats.next.title : 'Add an event here'}
        />
        <Stat
          label="Average crowd"
          value={stats.averageCrowd === null ? 'Not yet' : String(stats.averageCrowd)}
          note={venue.capacity ? `Room holds ${venue.capacity}` : 'Tickets sold per night'}
        />
        <Stat
          label="Average profit"
          value={stats.averageProfit === null ? 'Not yet' : formatCents(stats.averageProfit)}
          note="Nights with money logged"
        />
      </div>

      <div className="cirque-overview__grid">
        <div className="cirque-overview__main">
          <section className="cirque-card" aria-labelledby="venue-nights">
            <h2 id="venue-nights">Events at {venue.name}</h2>
            {nights.length === 0 ? (
              <p className="cirque-muted">Nothing here yet.</p>
            ) : (
              // Focusable so a keyboard can scroll it sideways when a long title makes it wider than the card.
              <div className="cirque-table-wrap" role="group" aria-label="Table of events" tabIndex={0}>
                <table className="cirque-table">
                  <thead>
                    <tr>
                      <th scope="col">Date</th>
                      <th scope="col">Event</th>
                      <th scope="col" className="cirque-table__optional">
                        Headliner
                      </th>
                      <th scope="col">Sold</th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {nights.map((n) => (
                      <Night key={n.id} night={n} />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
        <aside className="cirque-overview__side">
          {contacts && <ContactsCard contacts={contacts} collection="venues" id={venue.id} />}
          <section className="cirque-card" aria-labelledby="venue-notes">
            <h2 id="venue-notes">Team notes</h2>
            {notes?.contact || notes?.loadIn || notes?.curfew || notes?.notes ? (
              <dl className="cirque-facts">
                {notes.contact && <Fact label="Contact" value={notes.contact} />}
                {notes.loadIn && <Fact label="Load-in" value={notes.loadIn} />}
                {notes.curfew && <Fact label="Curfew" value={notes.curfew} />}
                {notes.notes && <Fact label="Anything else" value={notes.notes} />}
              </dl>
            ) : (
              <p className="cirque-muted">
                No notes yet.{' '}
                <Link href={`/admin/collections/venues/${venue.id}`}>
                  Add the contact, load-in and curfew
                </Link>
                .
              </p>
            )}
            <p className="cirque-muted">Only the team sees these.</p>
          </section>
          <section className="cirque-card" aria-labelledby="venue-site">
            <h2 id="venue-site">On the website</h2>
            <p>Every event here links to the venue page, with the address and a map.</p>
          </section>
        </aside>
      </div>
    </main>
  )
}

function Night({ night: n }: { night: VenueNight }) {
  return (
    <tr data-testid="venue-night">
      <td className="cirque-muted">{dayMonth(n.date)}</td>
      <td>
        <Link href={`/admin/collections/events/${n.id}/overview`}>{n.title}</Link>
      </td>
      <td className="cirque-table__optional">
        {n.headliner ?? <span className="cirque-muted">Not set</span>}
      </td>
      {/* "212 / 300" when tickets are sold here; just the count, or None, when they aren't. */}
      <td>
        {n.capacity ? (
          `${n.sold} / ${n.capacity}`
        ) : n.sold ? (
          String(n.sold)
        ) : (
          <span className="cirque-muted">None</span>
        )}
      </td>
      <td>
        <span className={`cirque-chip cirque-chip--${n.stage}`} title={STAGE_LABEL[n.stage]}>
          {SHORT_STAGE[n.stage]}
        </span>
      </td>
    </tr>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </>
  )
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="cirque-stat">
      <span className="cirque-stat__label">{label}</span>
      <strong className="cirque-stat__value">{value}</strong>
      <span className="cirque-muted">{note}</span>
    </div>
  )
}
