/** The mirror ball: pull it back and let go, and it flies the opposite way, like a slingshot. */
export type Vec = { x: number; y: number; z: number }
export type Ball = { at: Vec; speed: Vec; flying: boolean }

/** How far a finger can usefully pull, and how near the camera the ball then comes. */
export const MAX_PULL = 3.2
const PULL_DEPTH = 7
/** Seconds to cross the room: a full pull is quicker, and hits harder. */
const SLOW = 0.4
const FAST = 0.19
/** Pull of the chain back to rest, and how quickly the swinging dies down. */
const CHAIN = 9
const DRAG = 1.5

export const pullStrength = (dx: number, dy: number) => Math.min(1, Math.hypot(dx, dy) / MAX_PULL)

/** How near the viewer the ball hangs for this much pull. */
export const pullDepth = (strength: number, restZ: number) => restZ + strength * PULL_DEPTH

/** The spot on the wall a pull is aimed at: straight across from the finger. */
export function aimFor(dx: number, dy: number, rest: Vec, reach: { halfWidth: number; top: number }) {
  const strength = pullStrength(dx, dy)
  const length = Math.hypot(dx, dy) || 1
  const across = -(dx / length) * strength * reach.halfWidth * 1.35
  const up = -(dy / length) * strength * (reach.top - rest.y)
  return {
    x: Math.max(-reach.halfWidth, Math.min(reach.halfWidth, rest.x + across)),
    y: Math.max(0.8, Math.min(reach.top, rest.y + up)),
  }
}

/** Sends the ball from where it is to a spot on the wall. */
export function launch(ball: Ball, target: Vec, strength: number): Ball {
  const time = SLOW + (FAST - SLOW) * Math.max(0, Math.min(1, strength))
  const speed = { x: (target.x - ball.at.x) / time, y: (target.y - ball.at.y) / time, z: (target.z - ball.at.z) / time }
  return { at: { ...ball.at }, speed, flying: true }
}

/** Moves the ball on by `dt` seconds. It flies straight until it hits something, then swings on its chain. */
export function stepBall(ball: Ball, rest: Vec, dt: number): Ball {
  const at = { ...ball.at }
  const speed = { ...ball.speed }
  const fade = Math.exp(-DRAG * dt)
  for (const axis of ['x', 'y', 'z'] as const) {
    if (!ball.flying) speed[axis] = (speed[axis] + (rest[axis] - at[axis]) * CHAIN * dt) * fade
    at[axis] += speed[axis] * dt
  }
  return { at, speed, flying: ball.flying }
}

/** Bounces the ball back off whatever it just hit. */
export function rebound(ball: Ball): Ball {
  const { x, y, z } = ball.speed
  return { at: { ...ball.at }, speed: { x: x * 0.12, y: y * 0.1, z: Math.min(9, Math.abs(z) * 0.3) }, flying: false }
}
