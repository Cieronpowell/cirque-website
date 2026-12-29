import type { Box } from './layout'

type Point = [number, number]

/** Keeps the part of a shape on the inner side of the line half way between `from` and `to`. */
function cutHalfway(shape: Point[], from: Point, to: Point): Point[] {
  const side = ([x, y]: Point) => (x - (from[0] + to[0]) / 2) * (to[0] - from[0]) + (y - (from[1] + to[1]) / 2) * (to[1] - from[1])
  return shape.flatMap((a, i) => {
    const b = shape[(i + 1) % shape.length]
    const [sa, sb] = [side(a), side(b)]
    const out: Point[] = sa <= 0 ? [a] : []
    if (sa * sb < 0) out.push([a[0] + ((b[0] - a[0]) * sa) / (sa - sb), a[1] + ((b[1] - a[1]) * sa) / (sa - sb)])
    return out
  })
}

/**
 * Breaks a pane into shards around where it was hit: small slivers near the hit, big sheets further
 * out. Every shard is convex and together they cover the whole pane.
 */
export function shatterPane(pane: Box, hit: { x: number; y: number }, random: () => number = Math.random): Point[][] {
  const left = pane.x - pane.width / 2
  const bottom = pane.y - pane.height / 2
  const inside = ([x, y]: Point) => x > left && x < left + pane.width && y > bottom && y < bottom + pane.height
  const seeds: Point[] = []
  const size = Math.max(pane.width, pane.height)
  for (let ring = 0; ring < 5; ring++) {
    const around = 5 + ring * 2
    const turn = random() * Math.PI
    for (let i = 0; i < around; i++) {
      const angle = turn + ((i + random() * 0.6) / around) * Math.PI * 2
      const reach = size * (0.05 + 0.055 * ring + 0.045 * ring * ring) * (0.8 + random() * 0.4)
      const p: Point = [hit.x + Math.cos(angle) * reach, hit.y + Math.sin(angle) * reach]
      if (inside(p)) seeds.push(p)
    }
  }
  // A hit near a corner loses most of its rings off the edge, so crack the rest of the pane too.
  while (seeds.length < 16) seeds.push([left + random() * pane.width, bottom + random() * pane.height])
  const whole: Point[] = [
    [left, bottom],
    [left + pane.width, bottom],
    [left + pane.width, bottom + pane.height],
    [left, bottom + pane.height],
  ]
  return seeds
    .map((seed) => seeds.reduce((shape, other) => (other === seed ? shape : cutHalfway(shape, seed, other)), whole))
    .filter((shape) => shape.length > 2)
}
