import Link from 'next/link'

import { djLinks } from '@/lib/djs'
import { eventDateParts } from '@/lib/format'
import type { Contact } from '@/payload-types'
import { slotLabel, type DjGig, type DjOverview as Data } from '@/lib/admin/djOverview'
import { ContactsCard } from './ContactsCard'

/** Body of the DJ Overview tab. */
export function DjOverviewBody({ data, contacts = null }: { data: Data; contacts?: Contact[] | null }) {
  const { dj, upcoming, played } = data
  const links = djLinks(dj.links)
  const next = upcoming[0]
  return (
    <main className="cirque-overview" data-testid="dj-overview">
      <div className="cirque-overview__chips">
        {dj.resident && <span className="cirque-chip cirque-chip--listed">Resident DJ</span>}
        {(dj.genres ?? []).map((g) => (
          <span key={g} className="cirque-chip">
            {g}
          </span>
        ))}
      </div>
      {dj.basedIn && <p className="cirque-overview__when">{dj.basedIn}</p>}
      <div className="cirque-overview__actions">
        <Link className="cirque-button" href={`/admin/collections/djs/${dj.id}`}>
          Edit profile
        </Link>
        {dj.slug && (
          <a className="cirque-button cirque-button--ghost" href={`/djs/${dj.slug}`} target="_blank" rel="noreferrer">
            View on website
          </a>
        )}
      </div>

      <div className="cirque-stats">
        <Stat label="Nights with us" value={String(upcoming.length + played.length)} note={`${played.length} played`} />
        <Stat label="Next set" value={next ? dayMonth(next.date) : 'None booked'} note={next ? next.title : 'Add them to an event lineup'} />
        <Stat label="Photos tagged" value={String(data.photoCount)} note="Shown on their profile" />
      </div>

      <div className="cirque-overview__grid">
        <div className="cirque-overview__main">
          <Gigs id="dj-upcoming" title="Coming up" gigs={upcoming} empty="Not booked for anything yet." />
          <Gigs id="dj-played" title="Played at the Cirque" gigs={played} empty="No nights with us yet." />
        </div>
        <aside className="cirque-overview__side">
          {contacts && <ContactsCard contacts={contacts} collection="djs" id={dj.id} />}
          <section className="cirque-card" aria-labelledby="dj-bio">
            <h2 id="dj-bio">On the website</h2>
            <p>{dj.shortBio || <span className="cirque-muted">No short bio yet.</span>}</p>
          </section>
          <section className="cirque-card" aria-labelledby="dj-links">
            <h2 id="dj-links">Links</h2>
            {links.length ? (
              <ul className="cirque-list">
                {links.map(({ key, label, url }) => (
                  <li key={key}>
                    <a href={url} target="_blank" rel="noreferrer">
                      {label}
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="cirque-muted">No links yet.</p>
            )}
          </section>
        </aside>
      </div>
    </main>
  )
}

const dayMonth = (iso: string) => {
  const p = eventDateParts(iso)
  return `${p.day} ${p.month}`
}

function Gigs({ id, title, gigs, empty }: { id: string; title: string; gigs: DjGig[]; empty: string }) {
  return (
    <section className="cirque-card" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {gigs.length === 0 ? (
        <p className="cirque-muted">{empty}</p>
      ) : (
        <ul className="cirque-list">
          {gigs.map((g) => (
            <li key={g.id}>
              <span>
                <span className="cirque-muted">{dayMonth(g.date)}</span>{' '}
                <Link href={`/admin/collections/events/${g.id}/overview`}>{g.title}</Link>
                {g._status !== 'published' && <span className="cirque-todo"> · Draft</span>}
              </span>
              <span className="cirque-muted">{[g.venue, g.slot ? slotLabel(g.slot, g.ofSlots) : null].filter(Boolean).join(' · ')}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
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
