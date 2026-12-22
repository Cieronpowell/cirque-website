import type { AdminViewServerProps } from 'payload'
import { DefaultTemplate } from '@payloadcms/next/templates'
import { Gutter } from '@payloadcms/ui'
import { redirect } from 'next/navigation'

import { isAdminUser } from '@/lib/ticketing/access'
import { accountingColumns, accountingReport, eventDay, isMoneyColumn, type EventSummary } from '@/lib/ticketing/accounting'
import { formatCents } from '@/lib/ticketing/money'

const one = (v: unknown) => (Array.isArray(v) ? v[0] : v) as string | undefined

export async function AccountingView({ initPageResult, params, searchParams }: AdminViewServerProps) {
  const { req, visibleEntities, permissions, locale } = initPageResult
  if (!req.user) redirect('/admin/login?redirect=%2Fadmin%2Faccounting')
  // Payload doesn't check the admin role for custom views, so each one has to.
  if (!isAdminUser(req.user)) redirect('/door')

  const from = one(searchParams?.from) ?? null
  const to = one(searchParams?.to) ?? null
  const report = await accountingReport(req.payload, { from, to })
  const columns = accountingColumns(report)
  const qs = new URLSearchParams({ ...(report.from ? { from: report.from } : {}), ...(report.to ? { to: report.to } : {}) })

  const cell = (r: EventSummary, k: keyof EventSummary) =>
    isMoneyColumn(k) ? formatCents(r[k] as number) : k === 'date' ? eventDay(r) : String(r[k] ?? '')

  return (
    <DefaultTemplate
      i18n={req.i18n}
      locale={locale}
      params={params}
      payload={req.payload}
      permissions={permissions}
      searchParams={searchParams}
      user={req.user}
      visibleEntities={visibleEntities}
    >
      <Gutter>
        <main>
          <h1 style={{ margin: '24px 0 8px' }}>Accounts</h1>
          <p style={{ marginBottom: 16, maxWidth: 760 }}>
            Online sales are counted automatically. Add artist fees, venue costs, door takings and other items under Money → Income
            and expenses. Profit leaves out GST, which is shown separately. Amounts are CAD.
          </p>

          <form method="get" style={{ display: 'flex', gap: 12, alignItems: 'end', flexWrap: 'wrap', marginBottom: 16 }}>
            <label style={{ display: 'grid' }}>
              From
              <input type="date" name="from" defaultValue={report.from ?? ''} />
            </label>
            <label style={{ display: 'grid' }}>
              To
              <input type="date" name="to" defaultValue={report.to ?? ''} />
            </label>
            <button type="submit" className="btn btn--style-secondary" style={{ margin: 0 }}>
              Show
            </button>
            <a className="btn btn--style-primary" style={{ margin: 0 }} href={`/api/accounting/export.csv?${qs}`}>
              Download CSV
            </a>
          </form>

          <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', marginBottom: 16 }} data-testid="accounting-summary">
            <Stat label="Ticket sales" value={formatCents(report.totals.ticketSales)} />
            {report.totals.merchSales > 0 && <Stat label="Merch sales" value={formatCents(report.totals.merchSales)} />}
            <Stat label="Square fees" value={formatCents(report.totals.squareFees)} />
            <Stat label="Expenses" value={formatCents(report.totals.expenses)} />
            <Stat label="Profit (ex GST)" value={formatCents(report.totals.profit)} />
            <Stat label="GST owing" value={formatCents(report.gstOwing)} />
          </div>

          <div style={{ overflowX: 'auto' }} role="region" aria-label="Accounts by event" tabIndex={0}>
            <table className="table" style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  {columns.map(([k, label]) => (
                    <th
                      key={k}
                      scope="col"
                      style={{ textAlign: isMoneyColumn(k) ? 'right' : 'left', padding: '8px', whiteSpace: 'nowrap' }}
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...report.rows, report.totals].map((r, i) => (
                  <tr
                    key={r.eventId ?? `row-${i}`}
                    style={{ borderTop: '1px solid var(--theme-elevation-150)', fontWeight: r === report.totals ? 700 : 400 }}
                  >
                    {columns.map(([k]) => (
                      <td key={k} style={{ textAlign: isMoneyColumn(k) ? 'right' : 'left', padding: '8px', whiteSpace: 'nowrap' }}>
                        {cell(r, k)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {report.rows.length === 0 && <p style={{ padding: 8 }}>Nothing in this period yet.</p>}
          </div>
        </main>
      </Gutter>
    </DefaultTemplate>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div style={{ fontSize: 12, opacity: 0.7 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 700 }}>{value}</div>
    </div>
  )
}
