import type { Figure } from './lib/figure'
import type { Night } from './lib/night'
import type { Light } from './lib/score'
import type { Mood } from './conductor'

/** One stop on the page: what the plate shows and how it moves while it is in view. */
export type SceneSpec = {
  night: Night
  /** Spelled out in sand; "|" starts a second line. */
  text?: string
  tilt?: number
  house?: number
  dim?: number
  mood?: Mood
}

type Entry = { el: HTMLElement; spec: SceneSpec }
const entries = new Set<Entry>()
const listeners = new Set<() => void>()
/** Whether this page has any scenes at all, for `useSyncExternalStore`. */
export const hasScenes = () => entries.size > 0
export const watchScenes = (fn: () => void) => {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}
type Borrowed = { figure: Figure; light?: Light }
let borrowed: Borrowed | null = null

export function addScene(el: HTMLElement, spec: SceneSpec) {
  const entry = { el, spec }
  entries.add(entry)
  listeners.forEach((fn) => fn())
  return () => {
    entries.delete(entry)
    listeners.forEach((fn) => fn())
  }
}

/** Shows another figure for a while: a DJ being shown, or an email being typed. */
export const borrowPlate = (to: Borrowed | null) => void (borrowed = to)
export const borrowedPlate = () => borrowed

/** The scene under the middle of the screen, or null when none is on screen. */
export function sceneInView(height: number): Entry | null {
  let best: Entry | null = null
  let nearest = Infinity
  for (const e of entries) {
    const r = e.el.getBoundingClientRect()
    if (r.bottom <= 0 || r.top >= height) continue
    const off = Math.max(0, r.top - height * 0.55, height * 0.55 - r.bottom)
    if (off < nearest) [nearest, best] = [off, e]
  }
  return best
}
