import Link from 'next/link'

import { ACCOUNTS_PATH, accountPeriods, dayLabel, gstOf, moneyInOut, rangeLabel, rangeQuery, type MoneyLine } from '@/lib/admin/accounts'
import { eventHref } from '@/lib/admin/home'
import { eventDay, type AccountingReport, type EventSummary } from '@/lib/ticketing/accounting'
import { formatCents } from '@/lib/ticketing/money'

/** A dash for zero, so the amounts that matter stand out. */
const amount = (cents: number) => (cents === 0 ? '—' : formatCents(cents))

type Column = { label: string; value: (r: EventSummary) => string; optional?: boolean }

/** Body of the accounts page, kept apart from the Payload view so it can be tested alone. */
export function AccountsBody({ report, now }: { report: AccountingReport; now: Date }) {
  const { rows, totals } = report
  const { moneyIn, moneyOut, totalIn, totalOut } = moneyInOut(report)
  const hasMerch = totals.merchSales > 0
  const hasGst = rows.some((r) => r.gstCollected !== 0 || r.gstPaid !== 0)

  // Optional columns drop out on a phone. Everything else is in the CSV.
  const columns: Column[] = [
    { label: 'Tickets', value: (r) => String(r.ticketsSold), optional: true },
    { label: 'Ticket sales', value: (r) => amount(r.ticketSales) },
    ...(hasMerch ? [{ label: 'Merch sales', value: (r: EventSummary) => amount(r.merchSales) }] : []),
    { label: 'Other income', value: (r) => amount(r.otherIncome), optional: true },
    { label: 'Expenses', value: (r) => amount(r.expenses) },
    { label: 'Square fees', value: (r) => amount(r.squareFees), optional: true },
    { label: 'Refunds', value: (r) => amount(r.refunds), optional: true },
    ...(hasGst ? [{ label: 'GST owing', value: (r: EventSummary) => amount(gstOf(r)), optional: true }] : []),
  ]
  const optional = (c: Column) => (c.optional ? 'cirque-accounts__optional' : undefined)
  const cells = (r: EventSummary) => (
    <>
      {columns.map((c) => (
        <td key={c.label} className={optional(c)}>
          {c.value(r)}
        </td>
      ))}
      <td className={r.profit < 0 ? 'cirque-accounts__loss' : undefined}>
        <strong>{formatCents(r.profit)}</strong>
      </td>
    </>
  )

  return (
    <main className="cirque-accounts">
      <header className="cirque-accounts__header">
        <div>
          <h1>Accounts</h1>
          <p className="cirque-muted">Online sales are counted for you. Add everything else yourself. All amounts are in CAD.</p>
        </div>
        <div className="cirque-accounts__actions">
          <Link className="cirque-button" href="/admin/collections/ledger-entries/create">
            Add income or expense
          </Link>
          <a className="cirque-button cirque-button--ghost" href={`/api/accounting/export.csv${rangeQuery(report)}`}>
            Download CSV
          </a>
        </div>
      </header>

      <div className="cirque-accounts__filter">
        <nav aria-label="Period" className="cirque-pills">
          {accountPeriods(now, report).map((p) => (
            <Link key={p.label} href={p.href} className="cirque-pill" aria-current={p.current ? 'page' : undefined}>
              {p.label}
            </Link>
          ))}
        </nav>
        {/* Keyed by range: the boxes are uncontrolled, so a new period has to redraw them. */}
        <form key={rangeQuery(report)} method="get" action={ACCOUNTS_PATH} className="cirque-accounts__dates">
          <label className="cirque-field">
            From
            <input type="date" name="from" defaultValue={report.from ?? ''} />
          </label>
          <label className="cirque-field">
            To
            <input type="date" name="to" defaultValue={report.to ?? ''} />
          </label>
          <button type="submit" className="cirque-button cirque-button--ghost">
            Show dates
          </button>
        </form>
      </div>

      <div className="cirque-accounts__summary" data-testid="accounting-summary">
        <section className="cirque-card cirque-accounts__profit" aria-labelledby="acc-profit">
          <h2 id="acc-profit">{totals.profit < 0 ? 'Loss' : 'Profit'}</h2>
          <strong className={totals.profit < 0 ? 'cirque-accounts__loss' : undefined}>{formatCents(totals.profit)}</strong>
          <p className="cirque-muted">{rangeLabel(report)}</p>
          <p className="cirque-muted">Money in minus money out{hasGst ? ', leaving out GST' : ''}.</p>
        </section>
        <Lines id="acc-in" title="Money in" lines={moneyIn} total={totalIn} />
        <Lines id="acc-out" title="Money out" lines={moneyOut} total={totalOut} />
      </div>

      <section className="cirque-card" aria-labelledby="acc-events">
        <header className="cirque-card__head">
          <h2 id="acc-events">By event</h2>
          <Link href="/admin/collections/ledger-entries">All income and expenses</Link>
        </header>
        {rows.length === 0 ? (
          <p className="cirque-muted">Nothing in this period yet.</p>
        ) : (
          <div className="cirque-table-wrap" role="region" aria-label="Accounts by event" tabIndex={0}>
            <table className="cirque-accounts__table">
              <thead>
                <tr>
                  <th scope="col">Event</th>
                  {columns.map((c) => (
                    <th key={c.label} scope="col" className={optional(c)}>
                      {c.label}
                    </th>
                  ))}
                  <th scope="col">Profit</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.eventId ?? r.title}>
                    <th scope="row">
                      {r.eventId ? <Link href={`${eventHref(r.eventId)}/overview`}>{r.title}</Link> : r.title}
                      {r.date && <span className="cirque-muted">{dayLabel(eventDay(r))}</span>}
                    </th>
                    {cells(r)}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">Total</th>
                  {cells(totals)}
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        <p className="cirque-muted cirque-accounts__note">The CSV also lists orders, discounts, booking fees and GST for each event.</p>
      </section>
    </main>
  )
}

function Lines({ id, title, lines, total }: { id: string; title: string; lines: MoneyLine[]; total: number }) {
  return (
    <section className="cirque-card" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <dl className="cirque-accounts__lines">
        {[...lines, { label: 'Total', cents: total }].map((l) => (
          <div key={l.label}>
            <dt>{l.label}</dt>
            <dd>{formatCents(l.cents)}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
