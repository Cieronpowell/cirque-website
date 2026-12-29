/**
 * Breaks the sign's letters into pieces ahead of time, so phones don't have to. Writes
 * lib/letters.json, which the "What's the damage?" homepage builds its sign from.
 *
 *   node src/designs/whats-the-damage/scripts/shatterLetters.mjs path/to/Rye-Regular.ttf
 *
 * Needs two packages the site doesn't: pnpm add -D opentype.js polygon-clipping, and take them out after.
 * Only needed again if the font, the word or the number of pieces changes. Rye is on Google Fonts.
 * The same input always gives the same pieces.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import opentype from 'opentype.js'
import clip from 'polygon-clipping'

const fontPath = process.argv[2]
if (!fontPath) throw new Error('Pass the path to Rye-Regular.ttf')
const bytes = readFileSync(fontPath)
const font = opentype.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))

let seed = 7
const random = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0
  return seed / 2 ** 32
}
const round = (n) => Math.round(n * 1000) / 1000
const area = (ring) => ring.reduce((sum, [x, y], i) => sum + x * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * y, 0) / 2

/** A letter's outline as rings of points, 1 unit tall, sitting on y = 0. */
function outline(char, capHeight) {
  const size = 1 / capHeight
  const rings = []
  let ring = []
  let at = [0, 0]
  const curve = (points) => {
    for (let i = 1; i <= 6; i++) {
      const t = i / 6
      let p = [at, ...points]
      while (p.length > 1) p = p.slice(1).map((b, j) => [p[j][0] + (b[0] - p[j][0]) * t, p[j][1] + (b[1] - p[j][1]) * t])
      ring.push(p[0])
    }
  }
  for (const c of font.charToGlyph(char).path.commands) {
    if (c.type === 'M') ring = [[c.x, c.y]]
    if (c.type === 'L') ring.push([c.x, c.y])
    if (c.type === 'Q') curve([[c.x1, c.y1], [c.x, c.y]])
    if (c.type === 'C') curve([[c.x1, c.y1], [c.x2, c.y2], [c.x, c.y]])
    if (c.type === 'Z') rings.push(ring)
    else at = [c.x, c.y]
  }
  return rings.map((r) => r.map(([x, y]) => [x * size, y * size]))
}

/** Pushes the middle of an edge sideways, the same way from both sides, so cracks look torn rather than ruled. */
function tear(a, b, depth = 3) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  if (!depth || length < 0.05) return [a]
  const flip = a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]) ? 1 : -1
  const middle = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  // Smooth noise: both sides of a crack work out its middle with a hair's difference, and must agree.
  const push = 0.17 * flip * Math.sin(middle[0] * 83 + middle[1] * 61) * Math.cos(middle[0] * 47 - middle[1] * 97)
  const m = [middle[0] - (b[1] - a[1]) * push, middle[1] + (b[0] - a[0]) * push]
  return [...tear(a, m, depth - 1), ...tear(m, b, depth - 1)]
}

/** The part of the box nearer to `points[i]` than to any other point. */
function cell(points, i, [x0, y0, x1, y1]) {
  let poly = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
  const [px, py] = points[i]
  points.forEach(([qx, qy], j) => {
    if (j === i) return
    const side = ([x, y]) => (x - (px + qx) / 2) * (qx - px) + (y - (py + qy) / 2) * (qy - py)
    poly = poly.flatMap((a, k) => {
      const b = poly[(k + 1) % poly.length]
      const [sa, sb] = [side(a), side(b)]
      const cut = [a[0] + ((b[0] - a[0]) * sa) / (sa - sb), a[1] + ((b[1] - a[1]) * sa) / (sa - sb)]
      return [...(sa <= 0 ? [a] : []), ...(sa * sb < 0 ? [cut] : [])]
    })
  })
  return poly
}

const toSegment = ([x, y], [ax, ay], [bx, by]) => {
  const l = (bx - ax) ** 2 + (by - ay) ** 2
  const t = l ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l)) : 0
  return Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay))
}
const toOutline = (p, rings) => Math.min(...rings.flatMap((r) => r.map((a, i) => toSegment(p, a, r[(i + 1) % r.length]))))

/** Where the light bulbs go: a run just inside the edge of the letter. */
function bulbs(rings, inside) {
  const inset = 0.062
  const gap = 0.105
  const found = []
  for (const r of rings) {
    let walked = 0
    r.forEach((a, i) => {
      const b = r[(i + 1) % r.length]
      const length = Math.hypot(b[0] - a[0], b[1] - a[1])
      for (; walked < length; walked += 0.012) {
        const t = walked / length
        for (const s of [inset, -inset]) {
          const p = [a[0] + (b[0] - a[0]) * t - ((b[1] - a[1]) / length) * s, a[1] + (b[1] - a[1]) * t + ((b[0] - a[0]) / length) * s]
          if (inside(p) && toOutline(p, rings) > inset * 0.97 && found.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > gap)) found.push(p)
        }
      }
      walked -= length
    })
  }
  return found
}

const insideRings = (rings) => ([x, y]) =>
  rings.reduce((odd, r) => r.reduce((o, a, i) => {
    const b = r[(i + 1) % r.length]
    return a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0] ? !o : o
  }, odd), false)

function shatter(char, pieces, capHeight) {
  const rings = outline(char, capHeight)
  const xs = rings.flat().map((p) => p[0])
  const left = Math.min(...xs)
  for (const r of rings) for (const p of r) p[0] -= left
  const width = Math.max(...xs) - left
  const inside = insideRings(rings)
  const shape = clip.xor(...rings.map((r) => [r]))
  const seeds = []
  for (let tries = 0; seeds.length < pieces && tries < 5000; tries++) {
    const p = [random() * width, random() * 1.1 - 0.05]
    const gap = 0.42 / Math.sqrt(pieces)
    if (inside(p) && seeds.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > gap)) seeds.push(p)
  }
  const parts = []
  seeds.forEach((_, i) => {
    const poly = cell(seeds, i, [-0.5, -0.6, width + 0.5, 1.6])
    const torn = poly.flatMap((a, k) => tear(a, poly[(k + 1) % poly.length]))
    for (const polygon of clip.intersection(shape, [torn])) {
      if (Math.abs(area(polygon[0])) < 0.0015) continue
      parts.push(
        polygon.map((closed) => {
          const r = closed.slice(0, -1).filter((p, k, all) => Math.hypot(p[0] - all[(k + 1) % all.length][0], p[1] - all[(k + 1) % all.length][1]) > 0.002)
          // Third number: 1 when the edge that starts here is a crack, 0 when it is the letter's own edge.
          return r.flatMap((a, k) => {
            const b = r[(k + 1) % r.length]
            const crack = toOutline([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], rings) > 0.004
            return [round(a[0]), round(a[1]), crack ? 1 : 0]
          })
        }),
      )
    }
  })
  return { width: round(width), pieces: parts, bulbs: bulbs(rings, inside).map((p) => p.map(round)) }
}

const cap = Math.max(...font.charToGlyph('I').path.commands.map((c) => c.y ?? 0))
const letters = {}
for (const [char, pieces] of [['C', 24], ['I', 16], ['R', 26], ['Q', 28], ['U', 24], ['E', 24], ['T', 4], ['H', 5]]) letters[char] = shatter(char, pieces, cap)
const out = new URL('../lib/letters.json', import.meta.url)
writeFileSync(out, `${JSON.stringify(letters)}\n`)
for (const [c, l] of Object.entries(letters)) console.log(c, l.width, `${l.pieces.length} pieces`, `${l.bulbs.length} bulbs`)
