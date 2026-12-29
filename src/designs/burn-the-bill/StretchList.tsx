'use client'

import Link from '@/components/SiteLink'
import { useEffect, useRef } from 'react'

export type StretchRow = { key: string; href: string; text: string; left: string; right: string }

/** How tall each row is, as a share: the row at `focus` (counted in rows) swells and the rest make room. */
export function rowShares(count: number, focus: number | null) {
  return Array.from({ length: count }, (_, i) => (focus === null ? 1 : 1 + 2.6 * Math.exp(-((i - focus) ** 2) / 0.7)))
}

/**
 * Names printed right across the screen, one per row. The row in the middle of the screen, or under
 * the mouse, stretches tall. The list keeps its height, so nothing below it moves.
 */
export function StretchList({ rows, tone = 'dark' }: { rows: StretchRow[]; tone?: 'dark' | 'red' }) {
  const list = useRef<HTMLUListElement>(null)

  useEffect(() => {
    const el = list.current!
    const items = [...el.children] as HTMLElement[]
    const still = matchMedia('(prefers-reduced-motion: reduce)')
    let hovered: number | null = null
    let frame = 0
    const lay = () => {
      frame = 0
      const calm = still.matches || document.documentElement.dataset.motion === 'paused'
      const r = el.getBoundingClientRect()
      const middle = ((innerHeight * 0.5 - r.top) / r.height) * items.length - 0.5
      const focus = calm ? null : hovered ?? Math.min(Math.max(middle, 0), items.length - 1)
      rowShares(items.length, focus).forEach((s, i) => (items[i].style.flexGrow = s.toFixed(3)))
    }
    const ask = () => (frame ||= requestAnimationFrame(lay))
    const over = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      const i = items.findIndex((item) => item.contains(e.target as Node))
      if (i >= 0) hovered = i
      ask()
    }
    const out = () => {
      hovered = null
      ask()
    }
    lay()
    addEventListener('scroll', ask, { passive: true })
    addEventListener('resize', ask)
    el.addEventListener('pointerover', over)
    el.addEventListener('pointerleave', out)
    return () => {
      cancelAnimationFrame(frame)
      removeEventListener('scroll', ask)
      removeEventListener('resize', ask)
      el.removeEventListener('pointerover', over)
      el.removeEventListener('pointerleave', out)
    }
  }, [rows])

  const hover = tone === 'red' ? 'hover:bg-ink' : 'hover:bg-circus'
  return (
    <ul ref={list} className="flex flex-col" style={{ height: `calc(${rows.length} * clamp(112px, 15vw, 190px))` }}>
      {rows.map((row) => (
        <li key={row.key} className="flex min-h-0 basis-0 border-t border-cream/30 transition-[flex-grow] duration-150 ease-out" style={{ flexGrow: 1 }}>
          <Link href={row.href} data-testid="stretch-row" className={`flex min-w-0 flex-1 flex-col px-3.5 pb-2 pt-2 text-cream transition-colors md:px-[3.5vw] ${hover}`}>
            <span className="flex justify-between gap-4 text-xs font-bold uppercase tracking-[0.16em] md:text-sm">
              <span>{row.left}</span>
              <span className="text-right">{row.right}</span>
            </span>
            <Stretched text={row.text} className="mt-1 min-h-0 flex-1" />
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** One line of giant type pulled out to fill its box, whatever shape the box is. */
export function Stretched({ text, className = '' }: { text: string; className?: string }) {
  // Capitals fill the box to the top, so an accent (APRÈS) needs headroom or it is cut off.
  const accented = /\p{M}/u.test(text.normalize('NFD'))
  return (
    <svg viewBox={accented ? '0 -24 1000 124' : '0 0 1000 100'} preserveAspectRatio="none" className={`block w-full ${className}`} role="img" aria-label={text}>
      <text x="0" y="98" textLength="1000" lengthAdjust="spacingAndGlyphs" fill="currentColor" style={{ fontFamily: 'var(--font-giant)', fontSize: 113 }}>
        {text.toUpperCase()}
      </text>
    </svg>
  )
}
