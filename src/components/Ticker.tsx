'use client'

import Link from '@/components/SiteLink'
import type { FocusEvent } from 'react'

import type { TickerItem } from '@/lib/ticker'
import { MotionToggle } from './MotionToggle'

/**
 * Red scrolling news band (design 1b). Each item links to its page. The items are printed twice so
 * the loop is seamless; the second copy can be clicked, but keyboards and screen readers skip it.
 * The band waits while the mouse is over it, so a link can be clicked. When a keyboard reaches a
 * link, the band stops at its start and brings that link into view.
 */
export function Ticker({ items, label = 'News' }: { items: TickerItem[]; label?: string }) {
  if (!items.length) return null
  const row = (hidden: boolean) =>
    items.map((item, i) => (
      <li key={`${hidden ? 'b' : 'a'}${i}`} aria-hidden={hidden || undefined} className="shrink-0">
        <Link href={item.href} tabIndex={hidden ? -1 : undefined} className="block py-1 hover:underline">
          ✦ {item.text}
        </Link>
      </li>
    ))
  const reveal = (e: FocusEvent<HTMLElement>) => {
    // Keyboard focus only: moving the band under a mouse press would lose the click.
    if (e.target.matches('a:focus-visible')) e.target.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'instant' })
  }
  return (
    <section
      aria-label={label}
      onFocus={reveal}
      onBlur={(e) => {
        e.currentTarget.scrollLeft = 0
      }}
      className="relative z-10 overflow-hidden border-y-2 border-circus bg-oxblood py-1.5 md:py-2.5"
    >
      <ul className="animate-ticker tracked flex w-max gap-12 whitespace-nowrap text-sm font-bold text-cream hover:[animation-play-state:paused] has-[a:focus-visible]:animate-none md:text-base">
        {row(false)}
        {row(true)}
      </ul>
      <MotionToggle icon className="absolute inset-y-0 right-0 bg-oxblood px-3 text-cream" />
    </section>
  )
}
