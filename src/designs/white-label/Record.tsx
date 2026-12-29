'use client'

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import type { Kind } from './chapters'
import { createDeck, IDLE } from './deck'
import type { Pressing } from './scene/engine'
import { progressAt, type Stop } from './scene/path'
import { isSoftware, pacer, qualityFor } from './scene/quality'
import type { Side } from './tune'

/** Seconds the rewind takes, from the hand on the record to the needle back at the start. */
export const REWIND = 2.1

type Controls = { ready: boolean; rewind(): void }
const Deck = createContext<Controls>({ ready: false, rewind() {} })

/** A note in storage lets a slow computer, or a test, ask for the 3D record anyway. */
function forced() {
  try {
    return localStorage.getItem('cirque-white-label') === 'force'
  } catch {
    return false
  }
}

/**
 * The turntable behind the page. Scrolling moves the needle and dragging sideways moves the record.
 * If the device can't draw it, `data-wl` never becomes "live" and the page stays plain text and links.
 */
export function Record({ pressing, children }: { pressing: Pressing; children: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const actions = useRef({ rewind() {} })
  const [ready, setReady] = useState(false)
  const [side, setSide] = useState<Side>('A')
  const place = useRef<{ chapter: HTMLElement; past: number } | null>(null)
  const contents = JSON.stringify(pressing)

  useEffect(() => {
    const el = canvas.current!
    const area = wrap.current!
    const root = document.documentElement
    let gone = false
    let clean = () => {}
    /** Turning the record on or off changes how tall the page is, so note what's being read first. */
    const show = (live: boolean) => {
      const chapters = [...area.querySelectorAll<HTMLElement>('[data-wl-chapter]')]
      const middle = window.innerHeight / 2
      const chapter = chapters.filter((c) => c.getBoundingClientRect().top <= middle).at(-1)
      place.current =
        window.scrollY > 0 && chapter
          ? { chapter, past: area.getBoundingClientRect().bottom - middle }
          : null
      setReady(live)
    }
    const fail = () => {
      clean()
      show(false)
    }

    void (async () => {
      const nav = navigator as Navigator & { deviceMemory?: number }
      const probe = document.createElement('canvas').getContext('webgl2')
      if (!probe) return
      const info = probe.getExtension('WEBGL_debug_renderer_info')
      const chip = info ? String(probe.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ''
      probe.getExtension('WEBGL_lose_context')?.loseContext()
      if (isSoftware(chip) && !forced()) return
      const css = getComputedStyle(area)
      const block = css.getPropertyValue('--font-archivo').trim() || 'sans-serif'
      const brand = css.getPropertyValue('--font-rye').trim() || 'serif'
      const [{ createStage }] = await Promise.all([
        import('./scene/engine'),
        Promise.allSettled([
          document.fonts.load(`900 100px ${block}`),
          document.fonts.load(`100px ${brand}`),
        ]),
      ])
      // Don't move the page under someone who is typing.
      while (!gone) {
        const field = document.activeElement
        if (!field?.closest('form') || !area.contains(field)) break
        await new Promise((done) => field.addEventListener('blur', done, { once: true }))
        // Leaving the field may be them pressing the button, so let that land first.
        await new Promise((done) => setTimeout(done, 1000))
      }
      if (gone) return

      const made = JSON.parse(contents) as Pressing
      const kinds: Kind[] = made.chapters.map((c) => c.kind)
      const quality = qualityFor({
        width: window.innerWidth,
        pixelRatio: window.devicePixelRatio,
        cores: nav.hardwareConcurrency,
        memory: nav.deviceMemory,
      })
      const stage = createStage(el, made, { block, brand }, quality, () => still && wake())
      const deck = createDeck()
      const slow = pacer()
      let face: Side = 'A'
      let stops: Stop[] = []
      let visible = true
      let still = root.dataset.motion === 'paused'
      let frame = 0
      let then = 0
      let clock = 0

      const scrolled = () => {
        const p = progressAt(window.scrollY, stops)
        stage.go(p)
        deck.settle(p > stops.length - 1.4)
        // The record all but stops before the big night, and runs harder once it has landed.
        const at = kinds[Math.round(p)]
        deck.pace(at === 'hush' ? 0.05 : at === 'drop' || at === 'names' ? 1 : IDLE)
        if (still) wake()
      }
      const measure = () => {
        stops = [...area.querySelectorAll<HTMLElement>('[data-wl-chapter]')].map((c) => {
          const start = c.getBoundingClientRect().top + window.scrollY
          return { start, end: Math.max(start, start + c.offsetHeight - window.innerHeight) }
        })
        scrolled()
      }
      const step = (now: number) => {
        frame = 0
        const ms = then ? now - then : 16
        then = now
        const dt = Math.min(ms, 100) / 1000
        if (!still) {
          clock += dt
          deck.tick(dt)
          if (slow(ms)) stage.ease()
        }
        try {
          stage.draw(deck, clock, dt, still)
        } catch {
          fail()
          return
        }
        if (!still) wake()
      }
      function wake() {
        if (!frame && visible && !document.hidden && !gone) frame = requestAnimationFrame(step)
      }
      const awake = () => {
        then = 0
        wake()
      }

      let size = ''
      const resized = () => {
        // Phones resize the window as the address bar hides. Only redraw when the picture itself changed.
        const now = `${el.clientWidth}x${el.clientHeight}`
        if (now !== size) stage.resize()
        size = now
        measure()
      }

      // Dragging sideways is a hand on the record. Up and down is left to the page.
      let hand: { id: number; x: number; t: number } | null = null
      const down = (e: PointerEvent) => {
        if (still || !e.isPrimary || (e.target as Element).closest('a, button, input') || e.button)
          return
        hand = { id: e.pointerId, x: e.clientX, t: e.timeStamp }
      }
      const move = (e: PointerEvent) => {
        if (e.pointerType === 'mouse')
          stage.point(
            (e.clientX / window.innerWidth) * 2 - 1,
            1 - (e.clientY / window.innerHeight) * 2,
          )
        if (!hand || e.pointerId !== hand.id) return
        const gap = Math.max(1, e.timeStamp - hand.t)
        deck.hold(((hand.x - e.clientX) / gap) * 3)
        area.dataset.held = ''
        hand = { id: e.pointerId, x: e.clientX, t: e.timeStamp }
        clearTimeout(resting)
        // A finger that stops moving stops the record.
        resting = setTimeout(() => hand && deck.hold(0), 60)
      }
      let resting: ReturnType<typeof setTimeout> | undefined
      const up = () => {
        clearTimeout(resting)
        hand = null
        delete area.dataset.held
        deck.release()
      }

      actions.current = {
        rewind() {
          const next: Side = face === 'A' ? 'B' : 'A'
          const flip = () => {
            if (gone) return
            face = next
            stage.flip(face)
            setSide(face)
            if (still) wake()
          }
          // The button that was pressed is far below, so put the keyboard back at the top too.
          const home = () =>
            area.querySelector<HTMLElement>('[data-wl-chapter] a')?.focus({ preventScroll: true })
          if (still) {
            window.scrollTo({ top: 0, behavior: 'instant' })
            flip()
            home()
            return
          }
          if (deck.rewinding) return
          deck.rewind(REWIND)
          const from = window.scrollY
          const began = performance.now()
          // Scrolling or pausing on the way takes the page back from it.
          const stop = new AbortController()
          const once = { signal: stop.signal, passive: true }
          for (const kind of ['wheel', 'touchstart', 'keydown'] as const)
            window.addEventListener(kind, () => stop.abort(), once)
          const back = (now: number) => {
            if (gone) return stop.abort()
            if (stop.signal.aborted || still) {
              stop.abort()
              flip()
              return
            }
            const t = Math.min(1, (now - began) / (REWIND * 1000))
            // Slow to give, then all at once.
            const eased = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2
            window.scrollTo({ top: from * (1 - eased), behavior: 'instant' })
            if (t < 1) requestAnimationFrame(back)
            else {
              stop.abort()
              flip()
              home()
            }
          }
          requestAnimationFrame(back)
        },
      }

      const motion = new MutationObserver(() => {
        still = root.dataset.motion === 'paused'
        awake()
      })
      motion.observe(root, { attributes: true, attributeFilter: ['data-motion'] })
      const seen = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting
        awake()
      })
      seen.observe(area)
      const layout = new ResizeObserver(resized)
      layout.observe(document.body)
      layout.observe(el)
      const lost = (e: Event) => {
        e.preventDefault()
        fail()
      }
      const listen = new AbortController()
      const on = { signal: listen.signal, passive: true }
      window.addEventListener('scroll', scrolled, on)
      window.addEventListener('pointermove', move, on)
      window.addEventListener('pointerup', up, on)
      window.addEventListener('pointercancel', up, on)
      area.addEventListener('pointerdown', down, on)
      document.addEventListener('visibilitychange', awake, on)
      el.addEventListener('webglcontextlost', lost, { signal: listen.signal })
      clean = () => {
        gone = true
        cancelAnimationFrame(frame)
        clearTimeout(resting)
        listen.abort()
        motion.disconnect()
        seen.disconnect()
        layout.disconnect()
        stage.close()
      }
      resized()
      stage.draw(deck, 0, 0, still)
      show(true)
      wake()
    })().catch(fail) // The page underneath already says everything.

    return () => {
      if (!gone) clean()
      gone = true
    }
  }, [contents])

  useLayoutEffect(() => {
    const was = place.current
    place.current = null
    if (!was) return
    const box = was.chapter.getBoundingClientRect()
    const room = box.height - window.innerHeight
    // The middle of its stay when it's pinned, or just under the header when it isn't.
    const past = wrap.current!.getBoundingClientRect().bottom
    const beyond = was.past < 0 ? past - was.past - window.innerHeight / 2 : null
    window.scrollBy({
      top: beyond ?? (ready ? box.top + room / 2 : box.top - 80),
      behavior: 'instant',
    })
  }, [ready])

  return (
    <Deck value={{ ready, rewind: () => actions.current.rewind() }}>
      <div ref={wrap} className="wl-record" data-wl={ready ? 'live' : undefined} data-side={side}>
        <canvas ref={canvas} className="wl-canvas" aria-hidden data-testid="white-label" />
        {children}
      </div>
    </Deck>
  )
}

/** Pulls the record back to the start and turns it over. */
export function RewindButton() {
  const { ready, rewind } = useContext(Deck)
  if (!ready) return null
  return (
    <button type="button" className="wl-button" onClick={rewind}>
      Rewind
    </button>
  )
}
