'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

import { MotionToggle } from '@/components/MotionToggle'
import { Hand } from '@/lib/bill/fire'
import type { Poster } from '@/lib/bill/posters'
import { sheetTop, wallHeight, wallPosition } from '@/lib/bill/wall'
import { COVER, createWall } from './renderer'

/** Sharper than this costs a phone more than the eye gains. */
const MAX_DENSITY = 2
/** A still finger has to stay down this long before it lights the paper, so taps and swipes don't. */
const PRESS_MS = 130

/**
 * The wall: posters pasted one over another, filling the screen. Scrolling burns the top one away
 * from the bottom; pressing and holding burns it from under your finger. Everything on the posters is
 * also in ordinary text and links below, so nothing here is needed to use the site.
 */
export function BurnStage({ posters, fonts }: { posters: Poster[]; fonts: { giant: string; ornate: string; small: string } }) {
  const wall = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const next = useRef<HTMLButtonElement>(null)
  const burnFrom = useRef<(x: number, y: number) => void>(() => {})
  const [index, setIndex] = useState(0)
  const [state, setState] = useState<'loading' | 'live' | 'static'>('loading')
  const [touched, setTouched] = useState(false)

  useEffect(() => {
    const box = wall.current!
    const el = canvas.current!
    const css = getComputedStyle(el)
    // next/font renames its fonts, so ask the page what they ended up being called.
    const family = (name: string) => css.getPropertyValue(name).trim() || 'sans-serif'
    const named = { giant: family(fonts.giant), ornate: family(fonts.ornate), small: family(fonts.small) }

    let stopped = false
    let cleanUp = () => {}
    const start = () => {
      let gl: ReturnType<typeof createWall> = null
      try {
        gl = createWall(el, posters, named)
      } catch (error) {
        console.error(error)
      }
      if (!gl) return setState('static')
      cleanUp = run(gl)
      setState('live')
    }

    const run = (gl: NonNullable<ReturnType<typeof createWall>>) => {
      const hand = new Hand()
      const still = matchMedia('(prefers-reduced-motion: reduce)')
      const isCalm = () => still.matches || document.documentElement.dataset.motion === 'paused'
      const born = new Map<number, number>()
      const pointer: [number, number, number] = [0, 0, 0]
      let glow = 0
      let time = 0
      let last = 0
      let frame = 0
      let seen = true
      let shown = -2
      let short = 1
      let screen = 1
      let density = 1
      let slow = 0
      let covered = !isCalm() && box.getBoundingClientRect().top > -40
      let wait: ReturnType<typeof setTimeout> | undefined
      let from: [number, number] | null = null

      const fit = () => {
        const width = el.clientWidth
        const height = el.clientHeight
        if (!width || !height) return
        short = Math.min(width, height)
        screen = height
        const phone = width < 768
        gl.resize({ width, height, top: phone ? 64 : 84, bottom: el.getBoundingClientRect().bottom - bar.current!.getBoundingClientRect().top + 10 }, density)
        gl.prepare(0)
      }
      density = Math.min(devicePixelRatio || 1, MAX_DENSITY, 2300 / Math.max(el.clientWidth, el.clientHeight))
      fit()
      if (covered) hand.ignite(gl.size()[0] / 2, gl.size()[1] * 0.45)

      const draw = (now: number) => {
        frame = requestAnimationFrame(draw)
        const gap = last ? (now - last) / 1000 : 0.016
        last = now
        const dt = Math.min(gap, 0.05)
        const calm = isCalm()
        if (!calm) time += dt
        // A phone that can't keep up gets a softer picture rather than a jerky one.
        slow = gap > 0.026 && gap < 0.5 ? slow + 1 : Math.max(0, slow - 1)
        if (slow > 45 && density > 0.8) {
          density *= 0.75
          slow = 0
          fit()
        }
        const at = wallPosition(-box.getBoundingClientRect().top, screen, posters.length)
        if (calm) covered = false
        const [w, h] = gl.size()
        const done = !calm && hand.step(dt, Math.hypot(w, h))
        if (done) {
          hand.clear()
          if (covered) covered = false
          else if (at.index < posters.length - 1) {
            window.scrollTo({ top: box.offsetTop + sheetTop(at.index + 1, screen), behavior: 'instant' })
            at.index += 1
            at.burn = 0
          }
        }
        if (at.index !== shown) {
          // Scrolled on by hand: fires lit on the sheet before belong to it, not this one.
          if (shown >= 0 && !done) hand.clear()
          shown = at.index
          setIndex(at.index)
        }
        pointer[2] += (glow - pointer[2]) * Math.min(1, dt * 6)
        const top = covered ? COVER : at.index
        const lit = !covered && (at.burn > 0 || hand.fires.length > 0)
        for (const i of [top, ...(lit || covered ? [top + 1] : [])]) if (!born.has(i)) born.set(i, time)
        for (const i of born.keys()) if (i < top || i > top + 1) born.delete(i)
        gl.render({
          time,
          dt,
          index: top,
          scroll: covered ? 0 : at.burn,
          fires: hand.fires,
          ages: (i) => time - (born.get(i) ?? time),
          pointer,
          calm,
        })
      }

      const wake = () => {
        cancelAnimationFrame(frame)
        last = 0
        if (seen && !document.hidden) frame = requestAnimationFrame(draw)
      }
      // Print the next sheet while nothing is burning, so the first spark doesn't stutter.
      const ahead = setInterval(() => seen && !hand.fires.length && gl.prepare(Math.max(shown, 0) + 1), 400)

      const place = (e: PointerEvent): [number, number] => {
        const r = el.getBoundingClientRect()
        return [(e.clientX - r.left) / short, (e.clientY - r.top) / short]
      }
      const canBurn = () => !isCalm() && !covered && shown < posters.length - 1
      const down = (e: PointerEvent) => {
        if (e.button !== 0 || !canBurn()) return
        from = place(e)
        ;[pointer[0], pointer[1]] = from
        clearTimeout(wait)
        wait = setTimeout(() => {
          if (!from) return
          hand.press(...from)
          setTouched(true)
        }, PRESS_MS)
      }
      const move = (e: PointerEvent) => {
        const p = place(e)
        ;[pointer[0], pointer[1]] = p
        if (e.pointerType === 'mouse') glow = 1
        if (from && !hand.fires.length) from = p
        hand.move(...p)
      }
      const up = () => {
        clearTimeout(wait)
        from = null
        hand.release()
      }
      const leave = () => {
        glow = 0
        up()
      }
      const noMenu = (e: Event) => e.preventDefault()
      burnFrom.current = (x, y) => {
        if (shown >= posters.length - 1) return
        if (!canBurn()) window.scrollTo({ top: box.offsetTop + sheetTop(shown + 1, screen), behavior: 'instant' })
        else if (!hand.caught) {
          const r = el.getBoundingClientRect()
          hand.ignite((x - r.left) / short, (y - r.top) / short)
          setTouched(true)
        }
      }

      el.addEventListener('pointerdown', down)
      el.addEventListener('pointermove', move)
      window.addEventListener('pointerup', up)
      // The browser takes the finger over when it starts to scroll.
      el.addEventListener('pointercancel', up)
      el.addEventListener('pointerleave', leave)
      el.addEventListener('contextmenu', noMenu)
      document.addEventListener('visibilitychange', wake)
      const resized = new ResizeObserver(fit)
      resized.observe(el)
      const inView = new IntersectionObserver(([entry]) => {
        seen = entry.isIntersecting
        wake()
      })
      inView.observe(el)
      wake()

      return () => {
        cancelAnimationFrame(frame)
        clearInterval(ahead)
        clearTimeout(wait)
        resized.disconnect()
        inView.disconnect()
        el.removeEventListener('pointerdown', down)
        el.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', up)
        el.removeEventListener('pointercancel', up)
        el.removeEventListener('pointerleave', leave)
        el.removeEventListener('contextmenu', noMenu)
        document.removeEventListener('visibilitychange', wake)
        burnFrom.current = () => {}
      }
    }

    // Draw with the real letters, not a stand-in font; go ahead anyway if they never arrive.
    const load = Promise.all(Object.values(named).map((f) => document.fonts?.load(`400 40px ${f}`)))
    Promise.race([load.catch(() => {}), new Promise((r) => setTimeout(r, 2500))]).then(() => !stopped && start())
    return () => {
      stopped = true
      cleanUp()
    }
  }, [posters, fonts])

  const poster = posters[index]
  const last = index === posters.length - 1
  return (
    <div
      ref={wall}
      data-testid="burn-stage"
      data-state={state}
      data-sheet={index}
      className="relative bg-ink data-[state=static]:!h-[100lvh]"
      style={{ height: `${wallHeight(posters.length) * 100}lvh` }}
    >
      <div className="sticky top-0 h-[100lvh] overflow-hidden">
        <p
          aria-hidden
          className={`absolute inset-x-0 top-1/3 text-center font-display text-7xl leading-none text-cream md:text-[160px] ${state === 'static' ? '' : 'opacity-0'}`}
        >
          The Cirque
        </p>
        <canvas
          ref={canvas}
          aria-hidden
          className={`absolute inset-0 h-full w-full cursor-pointer touch-pan-y select-none [-webkit-touch-callout:none] ${state === 'live' ? '' : 'invisible'}`}
        />
        {/* Sits above a phone's address bar, whether the bar is showing or not. */}
        <div ref={bar} className="pointer-events-none absolute inset-x-0 bottom-[calc(100lvh-100svh)] px-3.5 pb-4 md:px-[3.5vw] md:pb-7">
          <div className="pointer-events-auto flex items-stretch gap-2 md:mx-auto md:max-w-2xl">
            <Link
              href={poster.href}
              aria-label={last || index === 0 ? undefined : `${poster.cta}: ${poster.name}`}
              className="flex min-h-14 flex-1 items-center justify-between gap-2 whitespace-nowrap bg-cream px-4 text-sm font-bold uppercase tracking-[0.12em] md:px-5 md:text-base text-stub-ink hover:bg-white"
            >
              {poster.cta} <span aria-hidden>→</span>
            </Link>
            {state === 'live' && !last && (
              <button
                ref={next}
                type="button"
                onClick={() => {
                  const r = next.current!.getBoundingClientRect()
                  burnFrom.current(r.left + r.width / 2, r.top)
                }}
                className="flex min-h-14 flex-1 items-center justify-center whitespace-nowrap border border-cream/40 bg-ink px-3 text-sm font-bold uppercase tracking-[0.08em] text-cream hover:bg-burgundy"
              >
                {touched ? 'Burn it' : 'Hold to burn'}
                <span className="sr-only"> and show the next poster</span>
              </button>
            )}
            <MotionToggle icon className="flex min-h-14 w-12 items-center justify-center border border-cream/40 bg-ink text-cream" />
          </div>
        </div>
      </div>
    </div>
  )
}
