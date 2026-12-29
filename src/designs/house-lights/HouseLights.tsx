'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'

import type { World } from './engine'
import { isSpelled, progressAt, type Stop } from './engine/journey'
import { qualityFor } from './engine/quality'
import type { WorldData } from './engine/types'
import './house-lights.css'

/** Where each chapter of the home page is pinned, read from the page itself. */
function readStops(): Stop[] {
  const vh = window.innerHeight
  return [...document.querySelectorAll<HTMLElement>('[data-chapter]')].map((el) => {
    const start = el.getBoundingClientRect().top + window.scrollY
    return { start, end: Math.max(start, start + el.offsetHeight - vh), drift: Number(el.dataset.drift ?? 0) }
  })
}

/** Marks a page header whose title the bulbs spell, so the stylesheet needn't show it twice. */
function markSpelled() {
  const hero = document.querySelector('[data-page-hero]')
  hero?.toggleAttribute('data-spelled', isSpelled(hero.querySelector('h1')?.textContent ?? ''))
}

/** A note in storage lets a slow computer, or a test, ask for the 3D room anyway. */
function forced() {
  try {
    return localStorage.getItem('cirque-world') === 'force'
  } catch {
    return false
  }
}

/**
 * The room behind every page. It stays put while pages change, so going from one page to another
 * flies the camera across the tent. Purely decorative: everything it shows is also on the page. If
 * the device can't draw it, <html> never gets data-world="live" and the page keeps its flat look.
 */
export function HouseLights({ data }: { data: WorldData }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const world = useRef<World>(null)
  const pathname = usePathname() || '/'
  const path = useRef(pathname)
  const refresh = useRef(() => {})
  // Compared by what it says, so a page refresh with the same events doesn't rebuild the room.
  const contents = JSON.stringify(data)

  useEffect(() => {
    const el = canvas.current
    if (!el) return
    let gone = false
    const root = document.documentElement
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
    let stops: Stop[] = []
    const scroll = () => {
      const y = window.scrollY
      const home = path.current === '/'
      if (home) world.current?.scrollTo(progressAt(y, stops))
      // Past the header of an inner page the room is out of sight, so let the phone rest.
      const near = home ? root.scrollHeight - y > window.innerHeight * 1.02 || y === 0 : y < window.innerHeight * 1.3
      world.current?.setRunning(!document.hidden && near)
    }
    const measure = () => {
      markSpelled()
      stops = readStops()
      scroll()
    }
    refresh.current = measure
    const stillness = () => world.current?.setStill(calm.matches || root.dataset.motion === 'paused')
    const pointer = (e: PointerEvent) => world.current?.pointer((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2)
    let width = window.innerWidth
    const resize = () => {
      // Phones resize the window as the address bar hides; only a real change needs a new picture.
      if (window.innerWidth !== width || el.clientHeight !== lastHeight) world.current?.resize()
      width = window.innerWidth
      lastHeight = el.clientHeight
      measure()
    }
    let lastHeight = el.clientHeight
    const motion = new MutationObserver(stillness)
    // The chapters grow once the room is live, and again as fonts and photos arrive.
    const layout = new ResizeObserver(measure)
    layout.observe(document.body)

    void (async () => {
      const css = getComputedStyle(root)
      const fonts = {
        display: css.getPropertyValue('--font-rye').trim() || 'Rye, Georgia, serif',
        sans: css.getPropertyValue('--font-josefin').trim() || 'sans-serif',
      }
      try {
        const [{ createWorld }] = await Promise.all([
          import('./engine'),
          // Loading also tries the stand-in font, which fails where Arial isn't installed. The real one still loads.
          Promise.allSettled([document.fonts?.load(`100px ${fonts.display}`), document.fonts?.load(`700 40px ${fonts.sans}`)]),
        ])
        if (gone) return
        const nav = navigator as Navigator & { deviceMemory?: number }
        const quality = qualityFor({ width: window.innerWidth, pixelRatio: window.devicePixelRatio, cores: nav.hardwareConcurrency, memory: nav.deviceMemory })
        const made = await createWorld(el, JSON.parse(contents) as WorldData, fonts, quality, { force: forced(), onReady: () => !gone && (root.dataset.world = 'live') })
        if (gone) return made.dispose()
        world.current = made
        // Lets the screenshot and clip scripts draw frame by frame.
        if (forced()) Object.assign(window, { cirqueWorld: made })
        made.goTo(path.current)
        stillness()
        measure()
      } catch (err) {
        if (process.env.NODE_ENV === 'development') console.warn('3D room not drawn', err)
        // No WebGL, or too slow for it: the flat page underneath is complete.
      }
    })()

    window.addEventListener('scroll', scroll, { passive: true })
    window.addEventListener('resize', resize)
    window.addEventListener('pointermove', pointer, { passive: true })
    document.addEventListener('visibilitychange', scroll)
    calm.addEventListener('change', stillness)
    motion.observe(root, { attributes: true, attributeFilter: ['data-motion'] })
    return () => {
      gone = true
      window.removeEventListener('scroll', scroll)
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', pointer)
      document.removeEventListener('visibilitychange', scroll)
      calm.removeEventListener('change', stillness)
      motion.disconnect()
      layout.disconnect()
      world.current?.dispose()
      world.current = null
      delete root.dataset.world
    }
  }, [contents])

  useEffect(() => {
    path.current = pathname
    world.current?.goTo(pathname)
    refresh.current()
  }, [pathname])

  return <canvas ref={canvas} aria-hidden data-testid="house-lights" className="house-lights" />
}
