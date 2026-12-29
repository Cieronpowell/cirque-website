/** What the 3D room needs to know about the site's content. Plain data, so it can cross from server to browser. */
export type WorldEvent = {
  slug: string
  title: string
  weekday: string
  day: string
  month: string
  where: string
  image: string | null
}
export type WorldDJ = { slug: string; name: string; image: string | null }
export type WorldData = { events: WorldEvent[]; residents: WorldDJ[]; photos: string[] }

/** How the bulbs arrange themselves. `word:` and `date:` spell out what follows. */
export type Formation = 'sign' | 'arch' | 'tent' | 'posters' | 'rays' | 'halo' | 'star' | `word:${string}` | `date:${string}`

/** Where the camera looks: it circles `target`, far enough back to fit a box `w` by `h`. */
export type Shot = { target: [number, number, number]; yaw: number; pitch: number; w: number; h: number; layout: 'centre' | 'beside' }

/** How the room is set: each value runs from 0 to 1. */
export type RoomState = {
  /** Entrance curtain: 0 closed, 1 open. */
  curtain: number
  /** Posters: 0 hoisted into the roof, 1 hanging in the ring. */
  posters: number
  /** Mirror ball spots around the room. */
  ball: number
  /** Mirror ball: 0 whole, 1 burst into photos. */
  burst: number
  /** Mirror ball height: 0 hanging, 1 pulled up out of the way. */
  hoist: number
  /** Stage lights and screens. */
  stage: number
  /** Overall red wash. */
  wash: number
  /** Moving beams. */
  beams: number
}
export type Ease = 'in' | 'out' | 'both'
export type Keyframe = { at: number; shot: Shot; state: RoomState; formation: Formation; /** Easing on the way here. */ ease?: Ease }
