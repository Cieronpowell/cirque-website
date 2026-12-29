import type { Kind } from '../chapters'

/** Sizes of the record, in grooves: one unit is one turn of the groove. */
export const GROOVES = 160
export const INNER = 116
export const OUTER = INNER + GROOVES
export const LABEL = 100

/**
 * One place for the camera to be. It orbits a point: `out` is how far from the spindle, `ahead` is
 * how far along the groove past the needle. `span`, `back` and `bunch` say where the record's detail
 * goes: spread evenly round it from above, or packed in front of the lens down in the groove.
 */
export type Shot = {
  /** Where the needle sits, from the spindle. */
  needle: number
  /** 0 looks at the spindle, 1 at the needle. */
  at: number
  up: number
  ahead: number
  far: number
  pitch: number
  yaw: number
  roll: number
  fov: number
  /** Moves the picture across and up the screen, clear of the words. */
  shift: [number, number]
  arm: number
  back: number
  span: number
  bunch: number
  /** Place along the pressed-in words. */
  track: number
}

/** How far apart chapters are along the pressed-in words. Far enough that only one set shows. */
export const GAP = 230

const D = Math.PI / 180

/** The camera's stops, one per chapter of the page. `aspect` is the screen's width over its height. */
export function shots(kinds: Kind[], aspect: number): Shot[] {
  const wide = aspect > 1
  // Far enough back that `width` by `height` of record fits the part of the screen it has.
  const fit = (width: number, height: number, fov: number) => {
    const t = Math.tan((fov * D) / 2)
    return Math.max(
      width / 2 / (t * aspect * (wide ? 0.46 : 0.94)),
      height / 2 / (t * (wide ? 0.86 : 0.56)),
    )
  }
  const read: Shot = {
    needle: 214,
    at: 1,
    up: 0,
    ahead: 0,
    far: fit(wide ? 72 : 78, 78, 46),
    pitch: 55,
    yaw: 0,
    roll: 0,
    fov: 46,
    shift: wide ? [0.42, 0] : [0, 0.24],
    arm: 0,
    back: 0.5,
    span: 1.7,
    bunch: 1.15,
    track: 0,
  }
  const label: Shot = {
    needle: OUTER - 5,
    at: 0,
    up: 0,
    ahead: 0,
    far: fit(250, 250, 34),
    pitch: 52,
    yaw: 38,
    roll: -6,
    fov: 34,
    shift: wide ? [0.4, 0.02] : [0, 0.3],
    arm: 1,
    back: Math.PI,
    span: Math.PI * 2,
    bunch: 1,
    track: 0,
  }
  const groove: Shot = {
    needle: OUTER - 13.5,
    at: 1,
    up: -0.1,
    ahead: 1.4,
    far: 4.6,
    pitch: 17,
    yaw: -5,
    roll: 4,
    fov: wide ? 52 : 66,
    shift: wide ? [0.3, 0] : [0, 0.26],
    arm: 1,
    back: 0.03,
    span: 2,
    bunch: 2.7,
    track: 0,
  }
  const looks: Record<Kind, Shot> = {
    label,
    groove,
    event: read,
    hush: {
      ...groove,
      up: -0.12,
      ahead: 0.5,
      far: 2.6,
      pitch: 7,
      yaw: 1.5,
      roll: -7,
      fov: wide ? 60 : 78,
      shift: wide ? [0.3, 0] : [0, 0.2],
    },
    drop: {
      ...read,
      far: fit(wide ? 66 : 72, 80, 46),
      shift: wide ? [0.42, 0] : [0, 0.2],
      pitch: 58,
    },
    names: { ...read, far: fit(wide ? 72 : 82, 88, 46) },
    residents: { ...read, far: fit(wide ? 72 : 82, 84, 46), shift: wide ? [0.42, 0] : [0, 0.38] },
    photos: { ...label, needle: 190, far: fit(300, 330, 34), pitch: 60, yaw: -24, roll: 5, arm: 0 },
    close: {
      ...label,
      needle: INNER + 3,
      far: fit(wide ? 218 : 250, 218, 30),
      pitch: 74,
      yaw: 0,
      roll: 0,
      fov: 30,
      shift: wide ? [0.4, 0.02] : [0, 0.46],
    },
  }
  // The needle works its way in as the page goes on, and the camera leans one way then the other.
  const last = kinds.length - 1
  return kinds.map((kind, i) => {
    const look = looks[kind]
    const shot = { ...look, track: i * GAP }
    if (look.at === 0) return shot
    const lean = i % 2 ? 1 : -1
    const needle = Math.round(OUTER - 14 - (i / last) * (wide ? 56 : 70)) + 0.5
    return look.far < 20
      ? { ...shot, needle }
      : { ...shot, needle: Math.min(needle, 230.5), yaw: lean * 5, roll: lean * -2.5 }
  })
}

const smooth = (t: number) => t * t * (3 - 2 * t)
const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** The camera part-way between two stops. Distance shrinks by a steady share, so a dive feels even. */
export function between(a: Shot, b: Shot, amount: number): Shot {
  const t = smooth(Math.max(0, Math.min(1, amount)))
  const far = a.far * (b.far / a.far) ** t
  // What it looks at moves only as fast as the distance does, or the dive would swing off sideways.
  const near = Math.abs(a.far - b.far) < 1e-3 ? t : (a.far - far) / (a.far - b.far)
  const m = (k: 'needle' | 'pitch' | 'yaw' | 'roll' | 'fov' | 'arm' | 'track') => mix(a[k], b[k], t)
  const n = (k: 'at' | 'up' | 'ahead' | 'back' | 'span') => mix(a[k], b[k], near)
  return {
    needle: m('needle'),
    pitch: m('pitch'),
    yaw: m('yaw'),
    roll: m('roll'),
    fov: m('fov'),
    arm: m('arm'),
    track: m('track'),
    at: n('at'),
    up: n('up'),
    ahead: n('ahead'),
    back: n('back'),
    span: n('span'),
    bunch: mix(a.bunch, b.bunch, near),
    shift: [mix(a.shift[0], b.shift[0], t), mix(a.shift[1], b.shift[1], t)],
    far,
  }
}

export function shotAt(all: Shot[], progress: number): Shot {
  const p = Math.max(0, Math.min(all.length - 1, progress))
  const i = Math.min(all.length - 2, Math.floor(p))
  return between(all[i], all[i + 1], p - i)
}

/** Where each chapter starts and stops being pinned to the screen, in pixels down the page. */
export type Stop = { start: number; end: number }

/** Turns a scroll position into chapters: 2 is resting on the third, 2.5 is half way to the fourth. */
export function progressAt(y: number, stops: Stop[]): number {
  for (let i = 0; i < stops.length; i++) {
    if (y <= stops[i].end) {
      if (i === 0 || y >= stops[i].start) return i
      const from = stops[i - 1].end
      return i - 1 + (y - from) / (stops[i].start - from)
    }
  }
  return Math.max(0, stops.length - 1)
}
