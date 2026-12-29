'use client'

import Link from '@/components/SiteLink'
import { useEffect, useMemo, useRef, useState } from 'react'

import { ArrowIcon } from '@/components/Icons'
import { nightOfDJ } from './lib/night'
import { conductor } from './conductor'
import { borrowPlate } from './scenes'

type DJ = { id: number | string; slug: string; name: string; genres: string[] }

/** Every name on the bills, each stretched by its own part of the beat. Tap one to see their shape. */
export function NameWall({ djs }: { djs: DJ[] }) {
  const list = useRef<HTMLUListElement>(null)
  const [showing, setShowing] = useState<string | null>(null)
  const nights = useMemo(() => new Map(djs.map((d) => [d.slug, nightOfDJ(d)])), [djs])

  useEffect(() => {
    let frame = 0
    const tick = () => {
      frame = requestAnimationFrame(tick)
      const ul = list.current
      if (!ul) return
      const box = ul.getBoundingClientRect()
      if (box.bottom < 0 || box.top > window.innerHeight) return
      const still = document.documentElement.dataset.motion === 'paused' || window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const b = conductor.beat()
      const parts = [b.kick, b.bass, b.snare, b.lead].map((age) => Math.exp(-Math.min(age, 9) * 7))
      ul.querySelectorAll<HTMLElement>('[data-name]').forEach((el, i) => {
        el.style.transform = still ? '' : `scaleY(${(1 + parts[i % 4] * 0.42).toFixed(3)})`
      })
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])

  const show = (slug: string) => {
    if (showing === slug) {
      setShowing(null)
      borrowPlate(null)
      return
    }
    const night = nights.get(slug)!
    setShowing(slug)
    borrowPlate({ figure: night.figure, light: night.score.light })
    conductor.solo(night)
  }
  // Scrolling away gives the plate back to the page.
  useEffect(() => {
    if (!showing || !list.current) return
    const watch = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) return
      setShowing(null)
      borrowPlate(null)
    })
    watch.observe(list.current)
    return () => watch.disconnect()
  }, [showing])
  useEffect(() => {
    if (!showing) conductor.solo(null)
  }, [showing])

  return (
    <ul ref={list} className="mt-8 md:mt-12">
      {djs.map((dj) => {
        const on = showing === dj.slug
        return (
          <li key={dj.id} className="flex items-center gap-3 border-t border-cream/20 last:border-b">
            <button type="button" aria-pressed={on} onClick={() => show(dj.slug)} className="group min-w-0 flex-1 py-3 text-left md:flex md:items-baseline md:gap-8 md:py-4">
              <span className="sr-only">{on ? 'Hide the shape of ' : 'Show the shape of '}</span>
              <span
                data-name
                className={`block origin-bottom font-display text-[clamp(1.9rem,9vw,6.5rem)] leading-[1.05] ${on ? 'text-ember' : 'text-cream group-hover:text-bulb'}`}
              >
                {dj.name}
              </span>
              <span className="mt-1 block text-cream/90">{dj.genres.join(', ')}</span>
            </button>
            <Link href={`/djs/${dj.slug}`} aria-label={`${dj.name}'s profile`} className="flex h-12 w-12 shrink-0 items-center justify-center text-cream hover:text-bulb">
              <ArrowIcon className="h-6 w-6" />
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
