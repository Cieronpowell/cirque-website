import Link from 'next/link'

/** Extra links in the admin sidebar. */
export function TicketingNavLinks() {
  return (
    <div style={{ display: 'grid', gap: 8, margin: '16px 0' }}>
      <Link href="/admin/scan" className="nav__link">
        Door scanner
      </Link>
      <Link href="/admin/accounting" className="nav__link">
        Accounts
      </Link>
    </div>
  )
}
