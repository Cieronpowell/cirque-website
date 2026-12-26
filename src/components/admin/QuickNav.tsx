import type { Payload } from 'payload'
import Link from 'next/link'

import { isFeatureOn } from '@/lib/featureFlags'
import { isSuperAdmin } from '@/lib/ticketing/access'

export const QUICK_NAV = [
  { href: '/admin/new-event', label: '+ Add an event', primary: true },
  { href: '/admin', label: 'Home' },
  { href: '/door', label: 'Door scanner' },
  { href: '/admin/accounting', label: 'Accounts' },
  { href: '/', label: 'View the website' },
] as const

const BACKUPS = { href: '/admin/backups', label: 'Backups' }

/** Shortcuts at the top of the admin menu, above the content sections. Super admins get Backups too, while it is on. */
export async function QuickNav({ payload, user }: { payload: Payload; user?: { role?: string | null } | null }) {
  const showBackups = isSuperAdmin(user) && (await isFeatureOn(payload, 'backups'))
  return (
    <nav className="cirque-quicknav" aria-label="Shortcuts">
      {[...QUICK_NAV, ...(showBackups ? [BACKUPS] : [])].map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={'primary' in item ? 'cirque-quicknav__add' : 'nav__link cirque-quicknav__link'}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  )
}
