import Link from 'next/link'
import type { Payload } from 'payload'

import { eventDateParts } from '@/lib/format'
import {
  HOME_ACTIONS,
  dateLine,
  greeting,
  nextUpLine,
  soldPercent,
  type ComingUpRow,
} from '@/lib/admin/home'
import { loadHomeData, type HomeData } from '@/lib/admin/homeData'
import { isAdminUser } from '@/lib/ticketing/access'
import { formatCents } from '@/lib/ticketing/money'

type Props = { payload: Payload; user?: { email?: string | null; role?: string | null } | null }

/**
 * The admin Home screen, above Payload's own dashboard cards (admin.components.beforeDashboard).
 * Admins only: door staff can't open the admin, and this renders nothing for them anyway.
 */
export async function AdminHome({ payload, user }: Props) {
  if (!isAdminUser(user)) return null
  const now = new Date()
  const data = await loadHomeData(payload, now)
  return <HomeView data={data} now={now} email={user?.email} />
}

const STATUS_CLASS: Record<ComingUpRow['status'], string> = {
  'On sale': 'ok',
  'Sold out': 'ok',
  Draft: 'warn',
  'Tickets elsewhere': 'muted',
  'No tickets yet': 'warn',
}

export function HomeView({ data, now, email }: { data: HomeData; now: Date; email?: string | null }) {
  const next = nextUpLine(data.comingUp[0], now)
  const m = data.month
  return (
    <div className="cirque-home">
      <header className="cirque-home__header">
        <p className="cirque-home__eyebrow">{dateLine(now)}</p>
        <h1 className="cirque-home__hello">{greeting(now, email)}</h1>
        <p className="cirque-home__next">
          {next ? (
            <>
              Next up: <Link href={next.href}>{next.title}</Link>
              {next.rest}
            </>
          ) : (
            'Nothing coming up yet. Add the next event to get started.'
          )}
        </p>
      </header>

      <section aria-labelledby="home-todo" className="cirque-home__section">
        <h2 id="home-todo" className="cirque-home__label">
          What do you want to do?
        </h2>
        <div className="cirque-home__actions">
          {HOME_ACTIONS.map((a) => (
            <Link key={a.href} href={a.href} className={`cirque-home__action${a.primary ? ' cirque-home__action--primary' : ''}`}>
              <strong>{a.title}</strong>
              <span>{a.text}</span>
            </Link>
          ))}
        </div>
      </section>

      <section aria-labelledby="home-needs" className="cirque-home__section">
        <h2 id="home-needs" className="cirque-home__label">
          Needs you · {data.needsYou.length}
        </h2>
        {data.needsYou.length === 0 ? (
          <p className="cirque-home__empty">All caught up.</p>
        ) : (
          <ul className="cirque-home__needs">
            {data.needsYou.map((n, i) => (
              <li key={`${n.kind}-${n.href}-${i}`}>
                <span>
                  <b>{n.kind}</b> · {n.text}
                </span>
                <Link href={n.href}>{n.action}</Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="home-up" className="cirque-home__section">
        <div className="cirque-home__row-head">
          <h2 id="home-up" className="cirque-home__label">
            Coming up
          </h2>
          <Link href="/admin/collections/events">All events</Link>
        </div>
        {data.comingUp.length === 0 ? (
          <p className="cirque-home__empty">No upcoming events.</p>
        ) : (
          <div className="cirque-home__table-wrap">
            <table className="cirque-home__table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Event</th>
                  <th scope="col">Venue</th>
                  <th scope="col">Lineup</th>
                  <th scope="col">Tickets</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {data.comingUp.map((r) => {
                  const d = eventDateParts(r.date)
                  return (
                    <tr key={r.id}>
                      <td>
                        <strong className="cirque-home__day">{d.day}</strong>
                        <span className="cirque-home__dim">
                          {d.month} · {d.weekday}
                        </span>
                      </td>
                      <td>
                        <Link href={r.href} className="cirque-home__title">
                          {r.title}
                        </Link>
                      </td>
                      <td className="cirque-home__muted">{r.venue || '—'}</td>
                      <td className={r.lineup.length ? 'cirque-home__muted' : 'cirque-home__warn'}>
                        {r.lineup.length ? r.lineup.join(', ') : 'No lineup yet'}
                      </td>
                      <td>
                        {r.capacity > 0 ? (
                          <>
                            <span className="cirque-home__bar" aria-hidden="true">
                              <span style={{ width: `${soldPercent(r.sold, r.capacity)}%` }} />
                            </span>
                            <span className="cirque-home__dim">
                              {r.sold} / {r.capacity}
                            </span>
                          </>
                        ) : (
                          <span className="cirque-home__dim">—</span>
                        )}
                      </td>
                      <td>
                        <span className={`cirque-home__status cirque-home__status--${STATUS_CLASS[r.status]}`}>{r.status}</span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="home-month" className="cirque-home__section">
        <div className="cirque-home__row-head">
          <h2 id="home-month" className="cirque-home__label">
            This month · {m.name}
          </h2>
          <Link href="/admin/accounting">Accounts</Link>
        </div>
        <div className="cirque-home__stats" data-testid="home-month">
          <Stat label="Tickets sold" value={String(m.ticketsSold)} />
          <Stat label="Ticket sales" value={formatCents(m.ticketSales)} />
          <Stat label="Profit so far" value={formatCents(m.profit)} />
          <Stat label="Newsletter signups" value={String(m.signups)} />
        </div>
      </section>

      <h2 className="cirque-home__label cirque-home__rest">Everything else</h2>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="cirque-home__stat">
      <p>{label}</p>
      <p>{value}</p>
    </div>
  )
}
