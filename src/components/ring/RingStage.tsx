'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'

import { conductor } from './conductor'
import { borrowedPlate, borrowPlate, sceneInView } from './scenes'
import { Stage, type Scene } from './stage'

const LOW_MOTION = '(prefers-reduced-motion: reduce)'

/**
 * The canvas behind the page. It lives in the layout so the sand and the music carry on between
 * pages, and only draws while a page has a scene on screen. Browsers without WebGL 2 keep the
 * ordinary headings, which are hidden only once `data-ring` says the sand is up.
 */
export function RingStage() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const pathname = usePathname()

  // A DJ or an email borrowing the plate gives it back when the page changes.
  useEffect(() => () => borrowPlate(null), [pathname])

  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const root = document.documentElement
    const lowMotion = window.matchMedia(LOW_MOTION)
    const still = () => lowMotion.matches || root.dataset.motion === 'paused'
    let stage: Stage | null = null
    let frame = 0
    let before = 0
    let drawnStill = ''
    let stopped = false
    let blank = false
    let size = { w: 0, h: 0 }

    const measure = () => {
      const w = el.clientWidth
      const h = el.clientHeight
      if (stage && (w !== size.w || h !== size.h)) {
        stage.resize(w, h, Math.min(window.devicePixelRatio || 1, 2))
        drawnStill = ''
      }
      size = { w, h }
    }

    const current = (): { scene: Scene; key: string } | null => {
      const active = sceneInView(window.innerHeight)
      if (!active) return null
      const { spec } = active
      const box = active.el.querySelector('[data-ring-plate]')?.getBoundingClientRect()
      if (!box) return null
      conductor.play(spec.night)
      conductor.setMood(spec.mood ?? 'full')
      const borrowed = borrowedPlate()
      return {
        key: `${spec.night.id}|${spec.text}|${borrowed?.figure.k1}|${Math.round(box.top)}`,
        scene: {
          figure: borrowed?.figure ?? spec.night.figure,
          light: borrowed?.light ?? spec.night.score.light,
          x: box.left + box.width / 2,
          y: box.top + box.height / 2,
          radius: box.width / 2,
          tilt: spec.tilt ?? 0,
          text: borrowed ? '' : (spec.text ?? ''),
          house: spec.house ?? 0,
          dim: spec.dim ?? 1,
        },
      }
    }

    const tick = (at: number) => {
      if (stopped) return
      frame = requestAnimationFrame(tick)
      const dt = Math.min(0.05, Math.max(0.001, (at - before) / 1000))
      before = at
      const view = current()
      el.style.visibility = view && !blank ? 'visible' : 'hidden'
      const beat = conductor.beat()
      if (!view || blank) return
      if (!stage) {
        const font = getComputedStyle(root).getPropertyValue('--font-rye') || 'serif'
        try {
          stage = new Stage(el, size.w < 768 ? 76_000 : 150_000, view.scene, font)
        } catch {
          // No WebGL 2: the page keeps its ordinary headings on a dark background, and its music.
          blank = true
          return
        }
        size = { w: 0, h: 0 }
        measure()
        root.dataset.ring = 'on'
      }
      if (still()) {
        if (view.key !== drawnStill) stage.still(view.scene, beat)
        drawnStill = view.key
        return
      }
      drawnStill = ''
      stage.frame(view.scene, beat, dt)
    }

    // Touches bend the sand and the sound. Vertical drags still scroll the page.
    const move = (e: PointerEvent) => {
      if (!stage || still()) return
      const p = stage.toPlate(e.clientX, e.clientY)
      const inside = Math.hypot(p.x, p.y) < 1.25
      const held = e.pointerType !== 'mouse' || e.buttons > 0
      stage.finger = { ...p, power: inside ? (held ? 1 : 0.4) : 0 }
      conductor.bend(inside && held ? Math.min(1, Math.max(0, e.clientX / size.w)) : null)
    }
    const lift = () => {
      if (stage) stage.finger.power = 0
      conductor.bend(null)
    }
    // Music from a tab you have left is a nuisance.
    const hide = () => document.hidden && conductor.close()
    const lost = (e: Event) => {
      e.preventDefault()
      blank = true
      delete root.dataset.ring
      el.style.visibility = 'hidden'
    }

    measure()
    // The letters are cut from the display face, so wait for it.
    const face = getComputedStyle(root).getPropertyValue('--font-rye').split(',')[0]
    void (document.fonts?.load(`100px ${face || 'serif'}`) ?? Promise.resolve())
      .catch(() => undefined)
      .then(() => {
        if (!stopped) frame = requestAnimationFrame(tick)
      })
    window.addEventListener('resize', measure)
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerdown', move, { passive: true })
    window.addEventListener('pointerup', lift)
    window.addEventListener('pointercancel', lift)
    document.addEventListener('visibilitychange', hide)
    el.addEventListener('webglcontextlost', lost)
    return () => {
      stopped = true
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', measure)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerdown', move)
      window.removeEventListener('pointerup', lift)
      window.removeEventListener('pointercancel', lift)
      document.removeEventListener('visibilitychange', hide)
      el.removeEventListener('webglcontextlost', lost)
      delete root.dataset.ring
      conductor.close()
    }
  }, [])

  return <canvas ref={canvas} aria-hidden data-testid="ring-stage" className="pointer-events-none invisible fixed inset-0 h-lvh w-full" />
}
