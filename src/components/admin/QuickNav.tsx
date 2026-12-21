import Link from 'next/link'

export const QUICK_NAV = [
  { href: '/admin/collections/events/create', label: '+ Add an event', primary: true },
  { href: '/admin', label: 'Home' },
  { href: '/door', label: 'Door scanner' },
  { href: '/admin/accounting', label: 'Accounts' },
  { href: '/', label: 'View the website' },
] as const

/** Shortcuts at the top of the admin menu, above the content sections. */
export function QuickNav() {
  return (
    <nav className="cirque-quicknav" aria-label="Shortcuts">
      {QUICK_NAV.map((item) => (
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
