'use client'

import Link from '@/components/SiteLink'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'

import { MotionToggle } from '@/components/MotionToggle'
import { photoDrift, signMatrix, signOpacity } from './project'
import { CHAPTERS, chapterAt, clockAt, PEAK, progressAt, smooth, stillAt, strollStops, type Span } from './timeline'
import './night.css'
import type { Night } from './scene/engine'

type Act = { name: string; photo: string | null }

/** The first moment of each chapter worth jumping to, as a share of the chapter. */
const ENTER = [0, 0.08, 0.3, 0.3, 0.12, 0.62]

const isStill = () => document.documentElement.dataset.motion === 'paused' || window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Runs the night behind the page. The content (`children`) is plain server-rendered HTML that works
 * without this; when WebGL is there, the scene starts and the signs, names and photos join it.
 */
export function NightStage({ acts, signs, children }: { acts: Act[]; signs: number; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const clock = useRef<HTMLParagraphElement>(null)
  const [on, setOn] = useState(false)
  const [chapter, setChapter] = useState(0)
  const actsKey = JSON.stringify(acts)

  useEffect(() => {
    const el = root.current!
    const surface = canvas.current!
    const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    if (saving || !window.WebGL2RenderingContext || !('DecompressionStream' in window)) return

    let night: Night | null = null
    let stopped = false
    let frame = 0
    const cleanup: (() => void)[] = []
    const playing: Act[] = JSON.parse(actsKey)
    const find = (q: string) => [...el.querySelectorAll<HTMLElement>(q)]
    const chapters = find('[data-chapter]')
    const signEls = find('.night-street > li')
    const actEls = find('.night-acts > li')
    const photoEls = find('.night-photos > li')

    const start = async () => {
      const [{ makeNight }, { loadTerrain }] = await Promise.all([import('./scene/engine'), import('./scene/terrain')])
      const family = getComputedStyle(el).getPropertyValue('--font-display').trim() || 'serif'
      const [terrain] = await Promise.all([
        loadTerrain('/designs/last-light/whistler-elevation.bin'),
        document.fonts.load(`100px ${family}`, 'THE CIRQUE').catch(() => null),
      ])
      if (stopped) return

      let width = 0
      let height = 0
      let tall = false
      let quality = 1
      let spans: Span[] = []
      const light = () => Math.min(surface.clientWidth, surface.clientHeight) < 700
      const best = () => Math.min(window.devicePixelRatio || 1, light() ? 1.75 : 1.5)

      const measure = () => {
        const top = el.getBoundingClientRect().top + window.scrollY
        spans = chapters.map((c) => ({ top: top + c.offsetTop, height: c.offsetHeight }))
        // The night ends when the view starts to scroll away, not a screen later.
        const end = spans[spans.length - 1]
        end.height = Math.max(1, end.height - window.innerHeight)
      }
      const fit = () => {
        const w = surface.clientWidth
        const h = surface.clientHeight
        // A phone turned on its side needs its own framing, so the scene is built again.
        if (!night || w < h !== tall) {
          night?.dispose()
          tall = w < h
          night = makeNight(surface, { terrain, font: family, signs: signEls.map(() => ({ title: '' })), acts: playing, light: light() })
        }
        width = w
        height = h
        night.resize(w, h, best() * quality)
        measure()
      }
      el.dataset.scene = 'on'
      fit()
      setOn(true)

      const target = () => {
        const t = progressAt(window.scrollY, spans)
        return isStill() ? stillAt(t, signEls.length, playing.length) : t
      }
      let t = target()
      let last = performance.now()
      let time = 12
      let slow = 0
      let drawn = -1
      let visible = true
      let shownChapter = -1
      let shownClock = ''

      const lay = () => {
        const n = night!
        const p = t - Math.floor(t)
        const c = Math.floor(t)
        const inStreet = t >= 1 && t < 2.2
        const vp = n.camera.projectionMatrix.clone().multiply(n.camera.matrixWorldInverse).elements
        const walked = inStreet ? n.street.walked(t) : 0
        signEls.forEach((li, i) => {
          const at = n.street.signPosition(i)
          const away = -at.z - walked
          const opacity = inStreet ? signOpacity(away) * smooth(1.01, 1.06, t) : 0
          const m = opacity > 0.01 ? signMatrix(vp, at, { width: li.offsetWidth, height: li.offsetHeight, metres: tall ? 1.62 : 1.8 }, { width, height }) : null
          // Still there for the keyboard and screen readers when out of sight; focusing one walks to it.
          li.style.opacity = m ? String(opacity) : '0'
          li.style.pointerEvents = m && opacity > 0.6 && away < 8 ? 'auto' : 'none'
          li.style.zIndex = String(100 - Math.round(away))
          if (m) li.style.transform = m
        })
        const act = c === 3 ? ((p - PEAK.from) / PEAK.length) * playing.length : -1
        actEls.forEach((li, i) => li.toggleAttribute('data-now', act >= i + 0.12 && act < i + 0.95))
        photoEls.forEach((li, i) => {
          const d = photoDrift(i, photoEls.length, isStill() ? 0.02 + (i / photoEls.length) * 0.56 + 0.22 : p)
          const still = isStill()
          li.style.visibility = c === 4 && d.shown ? 'visible' : 'hidden'
          const spread = Math.min(width, 1100)
          const y = still ? (i - (photoEls.length - 1) / 2) * 0.17 : d.y
          li.style.transform = `translate(-50%,-50%) translate(${(d.x * spread).toFixed(1)}px,${(y * height).toFixed(1)}px) rotate(${d.tilt.toFixed(2)}deg)`
        })
        const now = clockAt(t)
        if (now !== shownClock && clock.current) clock.current.textContent = shownClock = now
        if (c !== shownChapter) setChapter((shownChapter = c))
      }

      const loop = (at: number) => {
        frame = requestAnimationFrame(loop)
        const dt = Math.min(0.1, (at - last) / 1000)
        const took = at - last
        last = at
        if (!visible || document.hidden) return
        const still = isStill()
        const goal = target()
        // Glide after the scroll, but don't fly through the whole night after a jump.
        t = still || Math.abs(goal - t) > 0.6 ? goal : t + (goal - t) * (1 - Math.exp(-dt * 9))
        if (!still) time += dt
        if (still && drawn === t) return
        drawn = t
        night!.draw(t, time)
        lay()
        // Phones that can't keep up get a softer picture, not a slower one.
        slow = took > 26 ? slow + 1 : Math.max(0, slow - 0.5)
        if (slow > 24 && quality > 0.45) {
          quality *= 0.8
          slow = 0
          night!.resize(width, height, best() * quality)
        }
      }
      frame = requestAnimationFrame(loop)

      const redraw = () => {
        drawn = -1
      }
      const seen = new IntersectionObserver(([e]) => {
        visible = e.isIntersecting
      })
      seen.observe(surface)
      const sized = new ResizeObserver(() => {
        fit()
        redraw()
      })
      sized.observe(surface)
      sized.observe(el)
      window.addEventListener('cirque-motion-changed', redraw)

      // Tabbing to a sign or a name goes to that moment of the night.
      const goTo = (to: number, smoothly: boolean) => {
        const i = Math.floor(to)
        window.scrollTo({ top: spans[i].top + (to - i) * spans[i].height + 1, behavior: smoothly && !isStill() ? 'smooth' : 'instant' })
      }
      const onFocus = (e: FocusEvent) => {
        const target = e.target as HTMLElement
        if (!target.matches(':focus-visible')) return
        const sign = signEls.findIndex((li) => li.contains(target))
        const act = actEls.findIndex((li) => li.contains(target))
        if (sign >= 0) goTo(1 + strollStops(signEls.length)[sign], false)
        else if (act >= 0) goTo(3 + PEAK.from + (PEAK.length * (act + 0.6)) / playing.length, false)
      }
      el.addEventListener('focusin', onFocus)
      const onJump = (e: Event) => {
        const i = (e as CustomEvent<number>).detail
        goTo(i + ENTER[i], true)
      }
      el.addEventListener('night-jump', onJump)
      const lost = (e: Event) => {
        // The phone took the graphics memory back: carry on as an ordinary page.
        e.preventDefault()
        stop()
      }
      surface.addEventListener('webglcontextlost', lost)
      cleanup.push(() => {
        seen.disconnect()
        sized.disconnect()
        window.removeEventListener('cirque-motion-changed', redraw)
        el.removeEventListener('focusin', onFocus)
        el.removeEventListener('night-jump', onJump)
        surface.removeEventListener('webglcontextlost', lost)
      })
    }

    const stop = () => {
      stopped = true
      cancelAnimationFrame(frame)
      cleanup.splice(0).forEach((f) => f())
      delete el.dataset.scene
      for (const li of [...signEls, ...actEls, ...photoEls]) li.removeAttribute('style')
      night?.dispose()
      night = null
    }

    start().catch((err) => {
      console.error('The night scene could not start', err)
      stop()
    })
    return stop
  }, [actsKey])

  const jump = (i: number) => root.current?.dispatchEvent(new CustomEvent('night-jump', { detail: i }))

  return (
    <div ref={root} className="night" style={{ '--signs': Math.max(signs, 1), '--acts': Math.max(acts.length, 1) } as CSSProperties}>
      <div className="night-track" aria-hidden>
        <div className="night-canvas">
          <canvas ref={canvas} />
        </div>
      </div>
      <div className="night-track z-[5]">
        <div className="night-hud" data-testid="night-hud">
          {on && (
            <>
              <div className="absolute left-5 top-20 text-cream [text-shadow:0_1px_12px_rgb(0_0_0/0.75)] md:bottom-9 md:left-9 md:top-auto">
                <p ref={clock} data-testid="night-clock" className="font-display text-2xl leading-none md:text-4xl" />
                <p className="tracked mt-1 text-xs font-bold">{chapterAt(chapter).place}</p>
              </div>
              <div className="absolute right-4 top-20 md:bottom-9 md:right-8 md:top-auto">
                <MotionToggle icon className="flex min-h-10 min-w-10 items-center justify-center rounded-full bg-ink/70 text-cream" />
              </div>
              <nav aria-label="Through the night" className="absolute inset-y-0 right-0 hidden items-center pr-8 md:flex">
                <ol>
                  {CHAPTERS.map((c, i) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => jump(i)}
                        aria-current={i === chapter ? 'step' : undefined}
                        className="group flex min-h-9 w-full items-center justify-end gap-3 text-cream [text-shadow:0_1px_8px_rgb(0_0_0/0.9)]"
                      >
                        <span
                          className={`tracked text-xs font-bold transition-opacity ${i === chapter ? '' : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'}`}
                        >
                          {c.label}
                        </span>
                        <span className={`h-0.5 bg-current transition-all ${i === chapter ? 'w-9' : 'w-4 opacity-70'}`} />
                      </button>
                    </li>
                  ))}
                </ol>
              </nav>
              <Link
                href="/events"
                className="tracked absolute right-8 top-7 hidden bg-circus px-5 py-3 text-xs font-bold text-cream hover:bg-flare md:block md:data-[top]:hidden"
                data-top={chapter === 0 || undefined}
              >
                Tickets
              </Link>
            </>
          )}
        </div>
      </div>
      {children}
    </div>
  )
}
