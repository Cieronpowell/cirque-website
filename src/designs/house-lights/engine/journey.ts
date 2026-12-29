import type { Ease, Formation, Keyframe, RoomState, Shot, WorldData, WorldEvent } from './types'

/** Room sizes, in metres. The visitor starts outside at +z and walks towards -z. */
export const ROOM = { radius: 26, eave: 8, crown: 25, curtainZ: 27, ring: 9.5, stageZ: -17, ball: [0, 13.5, 0] as const, ballRadius: 2.3 }
export const MAX_POSTERS = 6
const POSTER_Y = 4

export const posterAngle = (i: number, count: number) => (i * Math.PI * 2) / Math.max(count, 5)

/** Chapters of the home page, in order. Each has a section with the same `data-chapter` on the page. */
export function chapters(data: Pick<WorldData, 'events' | 'residents'>) {
  return [
    'door',
    'room',
    ...(data.events.length ? ['next'] : []),
    // The first night has just had the date in lights, so the posters pick up from the second.
    ...data.events.slice(1, MAX_POSTERS).map((_, i) => `poster-${i + 1}`),
    ...(data.residents.length ? ['booth'] : []),
    'ball',
    'crown',
  ]
}

const dark: RoomState = { curtain: 1, posters: 0, ball: 0, burst: 0, hoist: 0, stage: 0, wash: 0.5, beams: 0 }

const SHOTS = {
  door: { target: [0, 5.2, 28.6], yaw: 0, pitch: -0.03, w: 10.9, h: 7.6, layout: 'centre' },
  threshold: { target: [0, 5, 27], yaw: 0, pitch: -0.09, w: 8.6, h: 8.6, layout: 'centre' },
  room: { target: [0, 11.5, -2], yaw: 0.16, pitch: -0.42, w: 11, h: 12, layout: 'centre' },
  next: { target: [0, 8, -4], yaw: -0.16, pitch: -0.16, w: 8.6, h: 9, layout: 'beside' },
  booth: { target: [0, 5, ROOM.stageZ], yaw: 0.1, pitch: -0.04, w: 9.6, h: 8, layout: 'beside' },
  ball: { target: [...ROOM.ball], yaw: 0.5, pitch: -0.12, w: 6.6, h: 6.6, layout: 'beside' },
  crown: { target: [0, 0, 0], yaw: 0.6, pitch: 1.49, w: 10.6, h: 11.4, layout: 'centre' },
} as const satisfies Record<string, Shot>

export function posterShot(i: number, count: number): Shot {
  const a = posterAngle(i, count)
  return {
    target: [-Math.sin(a) * ROOM.ring, POSTER_Y, -Math.cos(a) * ROOM.ring],
    yaw: a,
    pitch: 0.02,
    w: 4.2,
    h: 5.9,
    layout: 'beside',
  }
}

export const dateFormation = (e: Pick<WorldEvent, 'day' | 'month'>): Formation => `date:${Number(e.day)}|${e.month}`

/** The camera's route through the home page. `at` is the chapter number, so scrolling maps straight onto it. */
export function homeJourney(data: WorldData): Keyframe[] {
  const list = chapters(data)
  const count = Math.min(data.events.length, MAX_POSTERS)
  const keys: Keyframe[] = []
  for (const [at, id] of list.entries()) {
    if (id === 'door') {
      keys.push({ at, shot: SHOTS.door, formation: 'sign', state: { ...dark, curtain: 0, wash: 0.75 } })
      keys.push({ at: at + 0.5, shot: SHOTS.threshold, formation: 'arch', state: { ...dark, wash: 0.85, beams: 0.8, ball: 0.6 } })
    } else if (id === 'room') keys.push({ at, shot: SHOTS.room, formation: 'tent', state: { ...dark, ball: 0.85, beams: 1, wash: 0.8 } })
    else if (id === 'next') keys.push({ at, shot: SHOTS.next, formation: dateFormation(data.events[0]), state: { ...dark, wash: 0.35, beams: 0.5, ball: 0.15 } })
    else if (id.startsWith('poster-'))
      keys.push({ at, shot: posterShot(Number(id.slice(7)), count), formation: 'posters', state: { ...dark, posters: 1, wash: 0.55, ball: 0.5, beams: 0.35 } })
    else if (id === 'booth') keys.push({ at, shot: SHOTS.booth, formation: 'rays', state: { ...dark, stage: 1, wash: 0.7, beams: 1 } })
    else if (id === 'ball') {
      keys.push({ at: at - 0.35, shot: { ...SHOTS.ball, yaw: 0.2 }, formation: 'halo', ease: 'both', state: { ...dark, ball: 1, wash: 0.35, beams: 0.2 } })
      keys.push({ at, shot: SHOTS.ball, formation: 'tent', state: { ...dark, ball: 1, burst: 1, wash: 0.3, beams: 0.1 } })
    } else keys.push({ at, shot: SHOTS.crown, formation: 'star', state: { ...dark, hoist: 1, ball: 0.7, wash: 0.6, beams: 0.2 } })
  }
  return keys
}

const word = (text: string, yaw: number, state: Partial<RoomState>): Keyframe => ({
  at: 0,
  shot: { target: [0, 7.2, 0], yaw, pitch: -0.13, w: 10.5, h: 4.6, layout: 'centre' },
  formation: `word:${text}`,
  state: { ...dark, wash: 0.55, ball: 0.4, beams: 0.6, ...state },
})

/** Every page is a place in the room. Its big word is spelled in bulbs; the page's own heading stays for screen readers. */
export const PAGE_WORDS: Record<string, string> = {
  '/events': 'Events',
  '/djs': 'DJs',
  '/gallery': 'Gallery',
  '/merch': 'Merch',
}

/** Which way each page faces, and how the room is lit there. */
const PAGE_VIEWS: Record<string, [yaw: number, state: Partial<RoomState>]> = {
  '/events': [0.5, { ball: 0.7 }],
  '/djs': [0, { stage: 1, beams: 1 }],
  '/gallery': [1.9, { ball: 1 }],
  '/merch': [-1.2, {}],
}

/** Whether the bulbs already spell a page's title, so the page needn't print it twice. */
export const isSpelled = (title: string) => Object.values(PAGE_WORDS).includes(title)

/** Where a page (other than the home page) puts the camera. */
export function placeFor(pathname: string, data: WorldData): Keyframe {
  const path = pathname.replace(/\/+$/, '') || '/'
  const spelled = PAGE_WORDS[path]
  if (spelled) return word(spelled.toUpperCase(), ...PAGE_VIEWS[path])
  if (path === '/about') return word('WHISTLER', 2.15, {})
  if (path === '/signup') return { at: 0, shot: SHOTS.crown, formation: 'star', state: { ...dark, hoist: 1, wash: 0.6, ball: 0.6 } }
  const event = data.events.find((e) => path === `/events/${e.slug}`)
  if (event) return { ...word('', 0.15, { ball: 0.2 }), formation: dateFormation(event), shot: { ...SHOTS.next, target: [0, 5.7, -4], w: 9.4, h: 9.4, layout: 'centre' } }
  if (path.startsWith('/djs/')) return { at: 0, shot: { ...SHOTS.booth, layout: 'centre' }, formation: 'rays', state: { ...dark, stage: 1, beams: 1 } }
  // Orders, legal pages and anything else: the quiet room.
  return { at: 0, shot: SHOTS.room, formation: 'tent', state: { ...dark, ball: 0.5, beams: 0.4 } }
}

const clamp = (n: number) => Math.min(1, Math.max(0, n))
const EASES: Record<Ease, (t: number) => number> = {
  in: (t) => t * t,
  out: (t) => 1 - (1 - t) * (1 - t),
  both: (t) => t * t * t * (t * (t * 6 - 15) + 10),
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** A section of the page and where its pinned content starts and stops being pinned. */
export type Stop = { start: number; end: number; /** How far the camera moves on while pinned, 0 to 1. */ drift: number }

/** Turns a scroll position into a place on the journey: chapter 2, or 2.4 on the way to chapter 3. */
export function progressAt(scrollY: number, stops: Stop[]): number {
  if (!stops.length || scrollY <= stops[0].start) return 0
  for (const [i, s] of stops.entries()) {
    if (scrollY <= s.end) return i + s.drift * clamp((scrollY - s.start) / Math.max(1, s.end - s.start))
    const next = stops[i + 1]
    if (next && scrollY < next.start) return mix(i + s.drift, i + 1, clamp((scrollY - s.end) / Math.max(1, next.start - s.end)))
  }
  return stops.length - 1
}

export type Pose = { from: Keyframe; to: Keyframe; t: number; shot: Shot; state: RoomState }

export function mixShots(a: Shot, b: Shot, t: number): Shot {
  return {
    target: [mix(a.target[0], b.target[0], t), mix(a.target[1], b.target[1], t), mix(a.target[2], b.target[2], t)],
    yaw: mix(a.yaw, b.yaw, t),
    pitch: mix(a.pitch, b.pitch, t),
    w: mix(a.w, b.w, t),
    h: mix(a.h, b.h, t),
    layout: t < 0.5 ? a.layout : b.layout,
  }
}

export function mixStates(a: RoomState, b: RoomState, t: number): RoomState {
  const out = { ...a }
  for (const k of Object.keys(a) as (keyof RoomState)[]) out[k] = mix(a[k], b[k], t)
  return out
}

/** The camera, the lights and the bulbs at one point of the journey. */
export function poseAt(u: number, keys: Keyframe[]): Pose {
  const i = Math.max(0, keys.filter((k) => k.at <= u).length - 1)
  const from = keys[i]
  const to = keys[i + 1] ?? from
  const span = to.at - from.at
  const t = span > 0 ? EASES[to.ease ?? 'both'](clamp((u - from.at) / span)) : 0
  return { from, to, t, shot: mixShots(from.shot, to.shot, t), state: mixStates(from.state, to.state, t) }
}

/** The part of the screen a shot fills, and how far its centre moves off the middle, as shares of the screen. */
export function frameFor(layout: Shot['layout'], aspect: number) {
  const portrait = aspect < 1
  if (layout === 'centre') return portrait ? { w: 0.96, h: 0.6, x: 0, y: 0.08 } : { w: 0.8, h: 0.66, x: 0, y: 0.05 }
  return portrait ? { w: 0.92, h: 0.56, x: 0, y: 0.14 } : { w: 0.52, h: 0.86, x: 0.2, y: -0.02 }
}

/** How far back the camera must stand for the shot's box to fit its part of the screen. */
export function distanceFor(shot: Pick<Shot, 'w' | 'h'>, frame: { w: number; h: number }, aspect: number, fovDeg: number) {
  const half = Math.tan((fovDeg * Math.PI) / 360)
  return Math.max(shot.h / (2 * half * frame.h), shot.w / (2 * half * aspect * frame.w))
}
