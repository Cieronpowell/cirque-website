import Link from 'next/link'

import { EVENT_CATEGORIES } from '@/collections/Events'
import { formatEventDateTime, formatPrice } from '@/lib/format'
import { formatCents } from '@/lib/ticketing/money'
import { photoUploadHref } from '@/lib/admin/photoUpload'
import { venueOf } from '@/lib/venues'
import { STAGE_LABEL, tierStateLabel, type EventOverview as Data } from '@/lib/admin/eventOverview'

const edit = (collection: string, id: number | string) => `/admin/collections/${collection}/${id}`
const create = (collection: string) => `/admin/collections/${collection}/create`

/** Body of the event Overview tab, kept apart from the Payload view so it can be tested alone. */
export function EventOverviewBody({ data }: { data: Data }) {
  const { event, djs, stage, tiers, money } = data
  const category = EVENT_CATEGORIES.find((c) => c.value === event.category)?.label
  const others = (event.lineup ?? []).map((a) => a.name)
  const left = data.capacity - data.sold
  const venue = venueOf(event.venue)

  return (
    <main className="cirque-overview" data-testid="event-overview">
      <div className="cirque-overview__chips">
        <span className={`cirque-chip cirque-chip--${stage}`} data-testid="event-stage">
          {STAGE_LABEL[stage]}
        </span>
        {category && <span className="cirque-chip">{category}</span>}
      </div>
      <p className="cirque-overview__when">
        {formatEventDateTime(event.date)}
        {venue && (
          <>
            {' · '}
            <Link href={edit('venues', venue.id)} data-testid="event-venue">
              {venue.name}
            </Link>
          </>
        )}
      </p>
      <div className="cirque-overview__actions">
        <Link className="cirque-button" href={edit('events', event.id)}>
          Edit event
        </Link>
        {event._status === 'published' && event.slug && (
          <a className="cirque-button cirque-button--ghost" href={`/events/${event.slug}`} target="_blank" rel="noreferrer">
            View on website
          </a>
        )}
      </div>

      <div className="cirque-stats">
        <Stat label="Sold" value={data.capacity ? `${data.sold} / ${data.capacity}` : String(data.sold)} note={data.capacity ? `${Math.max(0, left)} left` : 'No ticket tiers'} />
        <Stat label="Ticket sales" value={formatCents(money.ticketSales - money.refunds)} note={`${formatCents(money.squareFees)} Square fees`} />
        <Stat label="Costs logged" value={formatCents(money.expenses)} note={plural(data.entries.filter((e) => e.type === 'expense').length, 'item')} />
        <Stat label="Profit so far" value={formatCents(money.profit)} note="Before GST" />
        <Stat label="Checked in" value={String(data.checkedIn)} note={data.sold ? `of ${data.sold} tickets` : 'Door scanner on the night'} />
      </div>

      <div className="cirque-overview__grid">
        <div className="cirque-overview__main">
          <section className="cirque-card" aria-labelledby="ov-lineup">
            <header className="cirque-card__head">
              <h2 id="ov-lineup">Lineup</h2>
              <Link href={edit('events', event.id)}>Change lineup</Link>
            </header>
            {djs.length + others.length === 0 ? (
              <p className="cirque-muted">No one yet. Add DJs on the Lineup tab.</p>
            ) : (
              <ol className="cirque-list">
                {djs.map((dj) => (
                  <li key={dj.id}>
                    <Link href={edit('djs', dj.id)}>{dj.name}</Link>
                    <span className="cirque-muted">{[dj.resident ? 'Resident' : null, dj.basedIn].filter(Boolean).join(' · ')}</span>
                  </li>
                ))}
                {others.map((name, i) => (
                  <li key={`${i}-${name}`}>
                    <span>{name}</span>
                    <span className="cirque-muted">No profile yet</span>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section className="cirque-card" aria-labelledby="ov-tickets">
            <header className="cirque-card__head">
              <h2 id="ov-tickets">Tickets</h2>
              <Link href={create('ticket-tiers')}>Add a tier</Link>
            </header>
            {tiers.length === 0 ? (
              <p className="cirque-muted">
                {event.ticketUrl && /^https?:\/\//.test(event.ticketUrl) ? (
                  <>
                    Sold somewhere else: <a href={event.ticketUrl}>{event.ticketUrl}</a>
                  </>
                ) : (
                  'Not on sale yet.'
                )}
              </p>
            ) : (
              <ul className="cirque-tiers">
                {tiers.map((t) => (
                  <li key={t.id} data-testid="tier-row">
                    <Link href={edit('ticket-tiers', t.id)}>
                      <strong>{t.name}</strong>
                    </Link>
                    <span>{formatPrice(t.price)}</span>
                    <span className="cirque-bar" aria-hidden="true">
                      <span style={{ width: `${t.percent}%` }} />
                    </span>
                    <span>
                      {t.sold} / {t.capacity}
                    </span>
                    <span className="cirque-muted">{tierStateLabel(t.state)}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="cirque-muted">
              <Link href={`/admin/collections/orders?where[event][equals]=${event.id}`}>Orders</Link> ·{' '}
              <Link href={`/admin/collections/tickets?where[event][equals]=${event.id}`}>Tickets</Link> ·{' '}
              <Link href={create('promo-codes')}>Make a promo code</Link>
            </p>
          </section>

          {data.guests && (
            <section className="cirque-card" aria-labelledby="ov-guests" data-testid="event-guests">
              <header className="cirque-card__head">
                <h2 id="ov-guests">Guest list</h2>
                <Link href={edit('events', event.id)}>Add guests</Link>
              </header>
              {data.guests.entries === 0 ? (
                <p className="cirque-muted">No one yet. Add names on the Tickets tab.</p>
              ) : (
                <p>
                  <Link href={`/admin/collections/guests?where[event][equals]=${event.id}`}>
                    {data.guests.arrived} of {data.guests.people} in
                  </Link>{' '}
                  <span className="cirque-muted">{plural(data.guests.entries, 'name')}, counting everyone they can bring</span>
                </p>
              )}
            </section>
          )}

          <section className="cirque-card" aria-labelledby="ov-money">
            <header className="cirque-card__head">
              <h2 id="ov-money">Money for this night</h2>
              <Link href={create('ledger-entries')}>Log a cost or takings</Link>
            </header>
            {data.entries.length === 0 ? (
              <p className="cirque-muted">Nothing logged yet: artist fees, venue, door takings, bar.</p>
            ) : (
              <ul className="cirque-money">
                {data.entries.map((e) => (
                  <li key={e.id}>
                    <Link href={edit('ledger-entries', e.id)}>{e.description}</Link>
                    <span>
                      {e.type === 'expense' ? '−' : '+'}
                      {formatPrice(e.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="cirque-overview__side">
          {data.runSheet && (
            <section className="cirque-card" aria-labelledby="ov-run" data-testid="event-run-sheet">
              <header className="cirque-card__head">
                <h2 id="ov-run">Run sheet</h2>
                <Link href={`${edit('events', event.id)}/run-sheet`}>{data.runSheet.sets ? 'Open' : 'Plan the night'}</Link>
              </header>
              <p className="cirque-muted">
                {data.runSheet.sets ? `${plural(data.runSheet.sets, 'set')}, ${data.runSheet.problems ? `${plural(data.runSheet.problems, 'thing')} to look at` : 'all checked'}` : 'No set times yet.'}
              </p>
            </section>
          )}
          {data.forecast && (
            <section className="cirque-card" aria-labelledby="ov-forecast" data-testid="event-forecast">
              <header className="cirque-card__head">
                <h2 id="ov-forecast">Forecast</h2>
                <Link href={`${edit('events', event.id)}/forecast`}>{data.forecast.costed ? 'Open' : 'Work it out'}</Link>
              </header>
              <p className="cirque-muted">
                {!data.forecast.costed
                  ? 'Add the costs to see how many people it needs.'
                  : data.forecast.need === null
                    ? 'A full room wouldn’t cover the costs.'
                    : `Needs ${data.forecast.need} people to cover its costs. ${data.sold} sold so far.`}
              </p>
            </section>
          )}
          <section className="cirque-card" aria-labelledby="ov-check">
            <h2 id="ov-check">Checklist</h2>
            <ul className="cirque-checklist">
              {data.checklist.map((c) => (
                <li key={c.label} data-done={c.done}>
                  <span className={c.done ? 'cirque-done' : 'cirque-todo'}>{c.done ? 'Done' : 'To do'}</span> {c.label}
                </li>
              ))}
            </ul>
          </section>
          <section className="cirque-card" aria-labelledby="ov-photos">
            <header className="cirque-card__head">
              <h2 id="ov-photos">Photos</h2>
              {data.bulkUpload && data.gallery && <Link href={photoUploadHref(data.gallery.id)}>Add photos</Link>}
            </header>
            {data.gallery ? (
              <p>
                <Link href={edit('galleries', data.gallery.id)}>
                  {data.gallery.photoCount ? `${data.gallery.photoCount} photos` : data.bulkUpload ? 'Gallery is empty' : 'Gallery is empty: add photos'}
                </Link>
              </p>
            ) : (
              <p className="cirque-muted">The gallery opens once the night has ended.</p>
            )}
          </section>
        </aside>
      </div>
    </main>
  )
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="cirque-stat">
      <span className="cirque-stat__label">{label}</span>
      <strong className="cirque-stat__value">{value}</strong>
      <span className="cirque-muted">{note}</span>
    </div>
  )
}
