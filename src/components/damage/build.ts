import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

import letters from '@/lib/damage/letters.json'
import { SIGN_DEPTH, type PlacedLetter } from '@/lib/damage/layout'

export type PieceShape = { geometry: THREE.BufferGeometry; home: THREE.Vector3; hull: Float32Array; radius: number }

/**
 * One broken piece of a letter as a solid, centred on itself. `rings` are the outline and any holes
 * as x, y, crack triples. `aKind` tells the paint apart: 0 front, 0.5 the letter's own side, 1 crack.
 */
export function pieceShape(rings: number[][], letter: PlacedLetter): PieceShape {
  const points = rings.map((r) => Array.from({ length: r.length / 3 }, (_, i) => new THREE.Vector2(letter.x + r[i * 3] * letter.scaleX, letter.y + r[i * 3 + 1] * letter.scaleY)))
  const cracks = rings.map((r) => Array.from({ length: r.length / 3 }, (_, i) => r[i * 3 + 2] === 1))
  const box = new THREE.Box2().setFromPoints(points[0])
  const middle = box.getCenter(new THREE.Vector2())
  const half = SIGN_DEPTH / 2
  const position: number[] = []
  const normal: number[] = []
  const kind: number[] = []
  const home: number[] = []
  const put = (p: THREE.Vector2, z: number, n: number[], k: number) => {
    position.push(p.x - middle.x, p.y - middle.y, z)
    normal.push(...n)
    kind.push(k)
    home.push(p.x, p.y)
  }
  const all = points.flat()
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(points[0], points.slice(1))) {
    const flat = THREE.ShapeUtils.area([all[a], all[b], all[c]]) > 0 ? [a, b, c] : [a, c, b]
    for (const i of flat) put(all[i], half, [0, 0, 1], 0)
    for (const i of [...flat].reverse()) put(all[i], -half, [0, 0, -1], 0.5)
  }
  points.forEach((ring, r) => {
    // Outlines run anticlockwise and holes clockwise once turned this way, so sides always face out.
    const forward = THREE.ShapeUtils.area(ring) > 0 === (r === 0)
    ring.forEach((_, i) => {
      const j = (i + 1) % ring.length
      const [a, b] = forward ? [ring[i], ring[j]] : [ring[j], ring[i]]
      const length = a.distanceTo(b) || 1
      const n = [(b.y - a.y) / length, -(b.x - a.x) / length, 0]
      const k = cracks[r][i] ? 1 : 0.5
      put(a, -half, n, k)
      put(b, -half, n, k)
      put(b, half, n, k)
      put(a, -half, n, k)
      put(b, half, n, k)
      put(a, half, n, k)
    })
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  geometry.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1))
  geometry.setAttribute('aHome', new THREE.Float32BufferAttribute(home, 2))
  const hull = new Float32Array(points[0].flatMap((p) => [p.x - middle.x, p.y - middle.y, half, p.x - middle.x, p.y - middle.y, -half]))
  return { geometry, home: new THREE.Vector3(middle.x, middle.y, 0.12 + half), hull, radius: box.getSize(new THREE.Vector2()).length() / 2 }
}

export const letterShapes = (letter: PlacedLetter) => letters[letter.char].pieces.map((rings) => pieceShape(rings, letter))
export const letterBulbs = (letter: PlacedLetter) => letters[letter.char].bulbs.map(([x, y]) => new THREE.Vector2(letter.x + x * letter.scaleX, letter.y + y * letter.scaleY))

/** A flat many-sided shard with a little thickness, centred on itself. */
export function shardGeometry(shape: [number, number][], thickness: number) {
  const x = shape.reduce((s, p) => s + p[0], 0) / shape.length
  const y = shape.reduce((s, p) => s + p[1], 0) / shape.length
  const outline = new THREE.Shape(shape.map((p) => new THREE.Vector2(p[0] - x, p[1] - y)))
  const geometry = new THREE.ExtrudeGeometry(outline, { depth: thickness, bevelEnabled: false }).translate(0, 0, -thickness / 2)
  const hull = new Float32Array(shape.flatMap((p) => [p[0] - x, p[1] - y, thickness / 2, p[0] - x, p[1] - y, -thickness / 2]))
  return { geometry, x, y, hull }
}

/** The mirror ball: rows of flat square mirrors, each set very slightly crooked so they flash one at a time. */
export function mirrorBall(radius: number, rows = 22) {
  const tiles: THREE.BufferGeometry[] = []
  const place = new THREE.Object3D()
  const edge = (Math.PI * radius) / rows
  for (let r = 0; r < rows; r++) {
    const lat = ((r + 0.5) / rows - 0.5) * Math.PI
    const count = Math.max(3, Math.round((Math.PI * 2 * radius * Math.cos(lat)) / edge))
    for (let i = 0; i < count; i++) {
      const lon = (i / count) * Math.PI * 2
      const wide = ((Math.PI * 2 * radius * Math.cos(lat)) / count) * 0.93
      place.position.setFromSphericalCoords(radius, Math.PI / 2 - lat, lon)
      place.lookAt(place.position.x * 2, place.position.y * 2, place.position.z * 2)
      place.rotateX((Math.random() - 0.5) * 0.24)
      place.rotateY((Math.random() - 0.5) * 0.24)
      place.updateMatrix()
      tiles.push(new THREE.PlaneGeometry(wide, edge * 0.93).applyMatrix4(place.matrix))
    }
  }
  return mergeGeometries(tiles)
}

/** What the mirrors reflect: a dark room with a few very bright lamps in it. */
export function roomReflections(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x090203)
  const lamp = (colour: number, power: number, x: number, y: number, z: number, w: number, h: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(power), side: THREE.DoubleSide }))
    m.position.set(x, y, z)
    m.lookAt(0, 0, 0)
    scene.add(m)
  }
  lamp(0xffe2bd, 26, -5, 6, 6, 2.6, 2.6)
  lamp(0xffd0a0, 16, 6, 3, 6, 1.2, 4)
  lamp(0xff2a1c, 14, -8, 0, 2, 2, 7)
  lamp(0xff1f3c, 12, 8, -2, 0, 3, 5)
  lamp(0xff5a30, 7, 0, -7, 4, 7, 2)
  lamp(0xffffff, 20, 2, 8, 2, 1, 3)
  lamp(0xd01a18, 4, 0, 1, -8, 14, 6)
  lamp(0xffe9d0, 12, -2, -3, 9, 0.8, 0.8)
  for (let i = 0; i < 60; i++) {
    const a = i * 2.4
    lamp(i % 3 ? 0xff3322 : 0xffe2bd, i % 2 ? 9 : 3, Math.cos(a) * 9, ((i * 7) % 15) - 7, Math.sin(a) * 9, 0.5, 0.5)
  }
  const pmrem = new THREE.PMREMGenerator(renderer)
  const map = pmrem.fromScene(scene, 0.04).texture
  pmrem.dispose()
  return map
}
