'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'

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
        active ? 'border-circus text-cream' : 'border-transparent text-cream/80 hover:text-cream'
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

  return (
    <header className="absolute inset-x-0 top-0 z-30">
      <nav
        aria-label="Main"
        className="mx-auto hidden max-w-6xl grid-cols-[1fr_auto_1fr] items-center gap-8 px-6 pt-8 md:grid"
      >
        <div className="flex gap-10">
          {leftLinks.map((l) => (
            <NavLink key={l.href} {...l} pathname={pathname} />
          ))}
        </div>
        <Link
          href="/"
          className={`font-display text-3xl text-cream transition-opacity ${onHome ? 'pointer-events-none opacity-0' : ''}`}
          aria-hidden={onHome}
          tabIndex={onHome ? -1 : undefined}
        >
          Cirque
        </Link>
        <div className="flex items-center justify-end gap-10">
          {rightLinks.map((l) => (
            <NavLink key={l.href} {...l} pathname={pathname} />
          ))}
          <Link
            href="/signup"
            className="tracked inline-flex items-center gap-2 rounded-sm border-2 border-circus px-4 py-2 text-sm text-cream outline outline-1 outline-offset-2 outline-circus/60 hover:bg-circus"
          >
            Sign up <ArrowIcon className="h-4 w-4" />
          </Link>
        </div>
      </nav>

      {/* Mobile */}
      <div className="relative md:hidden">
        <Link href="/" className="absolute left-5 top-5 font-display text-2xl text-cream">
          Cirque
        </Link>
        <details ref={menuRef} className="group">
          <summary className="ml-auto flex w-max cursor-pointer list-none px-5 pt-5 [&::-webkit-details-marker]:hidden">
            <span className="tracked rounded-sm border border-cream/60 px-3 py-1 text-xs">
              <span className="group-open:hidden">Menu</span>
              <span className="hidden group-open:inline">Close</span>
            </span>
          </summary>
          <nav
            aria-label="Mobile"
            className="mx-4 mt-3 flex flex-col gap-4 rounded-md border border-cream/20 bg-ink/95 p-5"
          >
            {[...leftLinks, ...rightLinks, { href: '/signup', label: 'Sign up' }].map((l) => (
              <NavLink key={l.href} {...l} pathname={pathname} />
            ))}
          </nav>
        </details>
      </div>
    </header>
  )
}
