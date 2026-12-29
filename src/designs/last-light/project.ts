import { smooth } from './timeline'

export type Placed = { x: number; y: number; z: number; turn: number }

/**
 * The CSS `matrix3d` that lays a flat element into the 3D scene, so a real link hangs in the street
 * and stays sharp, clickable and readable by screen readers. `viewProjection` is the camera's
 * combined matrix, column by column. Null when the sign is behind you.
 */
export function signMatrix(
  viewProjection: ArrayLike<number>,
  sign: Placed,
  element: { width: number; height: number; metres: number },
  screen: { width: number; height: number },
) {
  const m = viewProjection
  const s = element.metres / element.width
  const c = Math.cos(sign.turn) * s
  const d = -Math.sin(sign.turn) * s
  const w0 = -element.width / 2
  const h0 = element.height / 2
  // How clip space changes with each element pixel across, each pixel down, and at the corner.
  const across = [0, 1, 2, 3].map((i) => m[i] * c + m[8 + i] * d)
  const down = [0, 1, 2, 3].map((i) => -m[4 + i] * s)
  const corner = [0, 1, 2, 3].map((i) => m[i] * (sign.x + c * w0) + m[4 + i] * (sign.y + s * h0) + m[8 + i] * (sign.z + d * w0) + m[12 + i])
  const middle = corner[3] + (across[3] * element.width + down[3] * element.height) / 2
  if (middle < 0.4) return null
  const px = (v: number[]) => [((v[0] + v[3]) / 2) * screen.width, ((v[3] - v[1]) / 2) * screen.height, 0, v[3]]
  const values = [...px(across), ...px(down), 0, 0, 1, 0, ...px(corner)]
  return `matrix3d(${values.map((v) => +v.toFixed(6)).join(',')})`
}

/** Signs come out of the dark ahead, and are gone before you'd walk into them. */
export const signOpacity = (metresAway: number) => smooth(1.5, 2.7, metresAway) * (1 - smooth(15, 24, metresAway))

/** Where a photo is as it falls past, at `p` through the walk home: across and down in screen shares, and its tilt. */
export function photoDrift(i: number, count: number, p: number) {
  const from = 0.02 + (i / Math.max(count, 1)) * 0.56
  const k = (p - from) / 0.44
  const side = i % 2 ? 1 : -1
  return {
    x: side * (0.12 + 0.05 * Math.sin(i * 2.4)) + Math.sin(k * 4 + i) * 0.035,
    y: 0.95 - k * 1.9,
    tilt: side * (5 + ((i * 3) % 5)) + Math.sin(k * 5 + i * 2) * 5,
    shown: k > -0.05 && k < 1.05,
  }
}
