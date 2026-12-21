'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState, type MouseEvent } from 'react'

import { ArrowIcon } from './Icons'

export const leftLinks = [
  { href: '/', label: 'Home' },
  { href: '/events', label: 'Events' },
  { href: '/about', label: 'About' },
]
export const rightLinks = [
  { href: '/djs', label: 'DJs' },
  { href: '/gallery', label: 'Gallery' },
  { href: '/merch', label: 'Merch' },
]

export function isActive(pathname: string, href: string) {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`)
}

function NavLink({ href, label, pathname }: { href: string; label: string; pathname: string }) {
  const active = isActive(pathname, href)
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`tracked text-sm py-1 border-b-2 transition-colors ${
        active ? 'border-circus text-cream' : 'border-transparent text-cream/85 hover:text-cream'
      }`}
    >
      {label}
    </Link>
  )
}

export function SiteHeader() {
  const pathname = usePathname() || '/'
  const onHome = pathname === '/'
  const menuRef = useRef<HTMLDetailsElement>(null)

  // The header stays mounted across page changes, so close the mobile menu after navigating.
  useEffect(() => {
    if (menuRef.current) menuRef.current.open = false
  }, [pathname])

  // The menu covers the page, so while it's open the page behind doesn't scroll or take focus.
  const [menuOpen, setMenuOpen] = useState(false)
  useEffect(() => {
    if (!menuOpen) return
    const behind = document.querySelectorAll<HTMLElement>('main, footer')
    behind.forEach((el) => el.setAttribute('inert', ''))
    document.documentElement.style.overflow = 'hidden'
    // Turning a tablet can switch to the desktop header, which has no menu to close.
    const close = () => menuRef.current && (menuRef.current.open = false)
    const desktop = window.matchMedia?.('(min-width: 48rem)')
    desktop?.addEventListener('change', close)
    return () => {
      behind.forEach((el) => el.removeAttribute('inert'))
      document.documentElement.style.overflow = ''
      desktop?.removeEventListener('change', close)
    }
  }, [menuOpen])

  // Escape closes the menu too, and goes back to its button.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && menuRef.current?.open) {
        menuRef.current.open = false
        menuRef.current.querySelector('summary')?.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  // Tapping a link closes the menu, even the link for the page you're already on.
  const closeMenu = (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest('a') && menuRef.current) menuRef.current.open = false
  }

  return (
    <header className="absolute inset-x-0 top-0 z-30">
      <nav
        aria-label="Main"
        className="mx-auto hidden max-w-6xl grid-cols-[1fr_auto_1fr] items-center gap-3 px-6 pt-8 lg:gap-8 md:grid"
      >
        <div className="flex gap-3 lg:gap-7 xl:gap-10">
          {leftLinks.map((l) => (
            <NavLink key={l.href} {...l} pathname={pathname} />
          ))}
        </div>
        <Link
          href="/"
          className={`whitespace-nowrap font-display text-2xl text-cream lg:text-3xl transition-opacity ${onHome ? 'pointer-events-none opacity-0' : ''}`}
          aria-hidden={onHome}
          tabIndex={onHome ? -1 : undefined}
        >
          The Cirque
        </Link>
        <div className="flex items-center justify-end gap-3 lg:gap-7">
          {rightLinks.map((l) => (
            <NavLink key={l.href} {...l} pathname={pathname} />
          ))}
          <Link
            href="/signup"
            className="tracked inline-flex items-center gap-2 whitespace-nowrap border border-circus px-3 py-3 lg:px-5 text-sm text-cream hover:bg-circus"
          >
            Sign up <ArrowIcon className="hidden h-4 w-4 lg:block" />
          </Link>
        </div>
      </nav>

      {/* Mobile: slim top bar that stays put, with tickets one tap away and a full-screen menu. */}
      <div className="fixed inset-x-0 top-0 flex h-16 items-center justify-between border-b border-cream/15 bg-ink/95 px-4 md:hidden">
        <Link href="/" className="whitespace-nowrap font-display text-[0.9rem] text-cream min-[360px]:text-xl min-[390px]:text-2xl">
          The Cirque
        </Link>
        <div className="flex items-center min-[360px]:gap-1">
          <Link
            href="/events"
            className="tracked bg-circus px-3 py-2.5 text-xs font-bold text-cream hover:bg-flare"
          >
            Tickets
          </Link>
          <details ref={menuRef} className="group" onToggle={(e) => setMenuOpen(e.currentTarget.open)}>
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 [&::-webkit-details-marker]:hidden">
              <svg viewBox="0 0 24 24" aria-hidden className="h-6 w-6 text-cream" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <path className="group-open:hidden" d="M4 7h16M4 12h16M4 17h16" />
                <path className="hidden group-open:block" d="M6 6l12 12M18 6L6 18" />
              </svg>
              <span className="tracked text-xs">
                <span className="group-open:hidden">Menu</span>
                <span className="hidden group-open:inline">Close</span>
              </span>
            </summary>
            <nav
              aria-label="Mobile"
              onClick={closeMenu}
              className="fixed inset-x-0 bottom-0 top-16 overflow-y-auto bg-[radial-gradient(ellipse_at_50%_0%,#3e0e11_0%,#0d0909_70%)] px-8 pb-10 pt-4"
            >
              <ul>
                {[...leftLinks.slice(1), ...rightLinks].map((l) => (
                  <li key={l.href}>
                    <Link
                      href={l.href}
                      aria-current={isActive(pathname, l.href) ? 'page' : undefined}
                      className="flex items-center justify-between border-b border-dashed border-cream/25 py-4 font-display text-4xl text-cream aria-[current=page]:text-ember"
                    >
                      {l.label}
                      <ArrowIcon className="h-6 w-6 text-ember" />
                    </Link>
                  </li>
                ))}
              </ul>
              <Link href="/" className="tracked mt-6 block text-sm text-dust">
                Home
              </Link>
              <Link
                href="/signup"
                className="tracked mt-6 block border border-circus py-4 text-center text-sm font-bold text-cream"
              >
                Sign up for presale
              </Link>
            </nav>
          </details>
        </div>
      </div>
    </header>
  )
}
