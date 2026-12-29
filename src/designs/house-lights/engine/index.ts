import * as THREE from 'three'

import { arch, board, build, frame, halo, rays, roof, seeded, star, tentStrings, RIBS, type Bulbs } from './formations'
import { chapters, distanceFor, frameFor, homeJourney, MAX_POSTERS, placeFor, poseAt, posterAngle, ROOM } from './journey'
import { drawPoster, drawScreen, lettering, loadImage, photoSheet, signFace, type Fonts } from './prints'
import { isSoftware, pacer, type Quality } from './quality'
import * as S from './shaders'
import type { Formation, Keyframe, RoomState, Shot, WorldData } from './types'

export type World = {
  /** Which page the visitor is on. */
  goTo(pathname: string): void
  /** How far down the home page they are, in chapters. */
  scrollTo(u: number): void
  pointer(x: number, y: number): void
  resize(): void
  setStill(still: boolean): void
  setRunning(running: boolean): void
  /** Draws one frame `seconds` later, for filming at an even pace. `settle` finishes any move first. */
  step(seconds: number, settle?: boolean): void
  dispose(): void
}

const SIGN = { width: 8.4, at: [0, 5.3, 28.9] as [number, number, number] }
const GRID = 4
const PHOTOS = GRID * GRID

/** Builds the room and starts drawing it. Throws if the browser can't do WebGL. */
export async function createWorld(canvas: HTMLCanvasElement, data: WorldData, fonts: Fonts, q: Quality, opts: { force?: boolean; onReady: () => void }): Promise<World> {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: !opts.force })
  const gl = renderer.getContext()
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  if (!opts.force && isSoftware(String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)))) {
    renderer.dispose()
    throw new Error('No graphics chip to draw with')
  }
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace
  renderer.autoClear = true
  renderer.setClearColor(new THREE.Color(0.0025, 0.0004, 0.0005), 1)
  const junk: { dispose(): void }[] = [renderer]
  const keep = <T extends { dispose(): void }>(x: T) => (junk.push(x), x)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 140)
  const mirrorCamera = new THREE.PerspectiveCamera()

  // One set of light values shared by every surface.
  const light = {
    uTime: { value: 0 },
    uBall: { value: 0 },
    uSpin: { value: 0 },
    uWash: { value: 0.6 },
    uStage: { value: 0 },
    uSpotOn: { value: 1 },
    uBallPos: { value: new THREE.Vector3(...ROOM.ball) },
    uSpotPos: { value: new THREE.Vector3(5, 17, 12) },
    uSpotDir: { value: new THREE.Vector3(0, -1, 0) },
  }
  const sway = { value: 1 }
  const material = (vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform> = {}, extra: THREE.ShaderMaterialParameters = {}) =>
    keep(new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...light, ...uniforms }, ...extra }))
  const glow: THREE.ShaderMaterialParameters = { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }
  const add = (geometry: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D = scene) => {
    const m = new THREE.Mesh(keep(geometry), mat)
    m.frustumCulled = false
    parent.add(m)
    return m
  }
  const texture = (source: HTMLCanvasElement) => {
    const t = keep(new THREE.CanvasTexture(source))
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    return t
  }

  /* ---- Tent ---- */
  const around = RIBS * 6
  const down = 26
  const wallRows = 4
  const tent = new THREE.BufferGeometry()
  {
    const pos: number[] = []
    const uv: number[] = []
    const index: number[] = []
    for (let j = 0; j <= down + wallRows; j++) {
      for (let i = 0; i <= around; i++) {
        const a = (i / around) * Math.PI * 2
        const inRib = Math.sin(((i % 6) / 6) * Math.PI)
        let r: number
        let y: number
        if (j <= down) {
          const p = roof(j / down)
          y = p.y - inRib * 0.9 * (j / down)
          r = p.r
        } else {
          const w = (j - down) / wallRows
          y = (ROOM.eave - inRib * 0.9) * (1 - w)
          r = ROOM.radius + inRib * 0.7
        }
        pos.push(Math.sin(a) * r, y, Math.cos(a) * r)
        uv.push(i / around, 1 - j / (down + wallRows))
      }
    }
    const row = around + 1
    for (let j = 0; j < down + wallRows; j++)
      for (let i = 0; i < around; i++) {
        // Leave the wall open where the visitor walks in.
        if (j >= down && (i < 6 || i >= around - 6)) continue
        const k = j * row + i
        index.push(k, k + 1, k + row, k + 1, k + row + 1, k + row)
      }
    tent.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    tent.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    tent.setIndex(index)
    tent.computeVertexNormals()
  }
  add(tent, material(S.SURFACE_VERT, S.TENT_FRAG, {}, { side: THREE.DoubleSide }))

  /* ---- Entrance: curtain and light board ---- */
  const open = { value: 0 }
  const signLit = { value: 1 }
  const entrance = new THREE.Group()
  scene.add(entrance)
  const curtainGeometry = keep(new THREE.PlaneGeometry(1, 1, 200, 18))
  for (const side of [-1, 1]) {
    const m = new THREE.Mesh(
      curtainGeometry,
      material(
        S.CURTAIN_VERT,
        S.CURTAIN_FRAG,
        { uOpen: open, uSway: sway, uSide: { value: side }, uW: { value: 19 }, uH: { value: 17 }, uSign: signLit, uSignPos: { value: new THREE.Vector3(...SIGN.at) } },
        { side: THREE.DoubleSide },
      ),
    )
    m.position.set(0, 0, ROOM.curtainZ)
    m.frustumCulled = false
    entrance.add(m)
  }
  const signMask = lettering([{ text: 'THE', size: 0.5 }, { text: 'CIRQUE', size: 1 }], fonts, 0.03)
  const pad = 70
  const face = signFace(signMask, pad)
  const boardW = SIGN.width * (face.width / signMask.width)
  const boardH = boardW * (face.height / face.width)
  const sign = new THREE.Group()
  sign.position.set(...SIGN.at)
  entrance.add(sign)
  const faceMesh = add(new THREE.PlaneGeometry(boardW, boardH), material(S.SURFACE_VERT, S.SIGN_FRAG, { uMap: { value: texture(face) }, uLit: signLit }), sign)
  faceMesh.position.z = -0.12
  const paint = (hex: string, uGlow = 0.02, stripe?: string, stripes = 0) =>
    material(S.SURFACE_VERT, S.PROP_FRAG, { uColor: { value: new THREE.Color(hex) }, uStripe: { value: new THREE.Color(stripe ?? hex) }, uStripes: { value: stripes }, uGlow: { value: uGlow } }, { side: THREE.DoubleSide })
  const red = paint('#7a1519', 0.12)
  const black = paint('#1a1010')
  for (const [w, h, x, y] of [
    [boardW + 0.7, 0.36, 0, boardH / 2 + 0.17],
    [boardW + 0.7, 0.36, 0, -boardH / 2 - 0.17],
    [0.36, boardH + 0.3, boardW / 2 + 0.17, 0],
    [0.36, boardH + 0.3, -boardW / 2 - 0.17, 0],
  ])
    add(new THREE.BoxGeometry(w, h, 0.5), red, sign).position.set(x, y, 0)
  for (const x of [-boardW * 0.36, boardW * 0.36]) add(new THREE.CylinderGeometry(0.03, 0.03, 14, 5), black, sign).position.set(x, boardH / 2 + 7, -0.1)

  /* ---- Floor ---- */
  const mirrorTarget = keep(new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType }))
  const floorUniforms = { uMirror: { value: mirrorTarget.texture }, uMirrorOn: { value: q.mirror ? 1 : 0 }, uScreen: { value: new THREE.Vector2(1, 1) } }
  const floor = add(new THREE.PlaneGeometry(130, 130).rotateX(-Math.PI / 2), material(S.SURFACE_VERT, S.FLOOR_FRAG, floorUniforms))

  /* ---- Ring and rig ---- */
  const curbProfile = [new THREE.Vector2(6.1, 0), new THREE.Vector2(6.1, 0.42), new THREE.Vector2(6.25, 0.5), new THREE.Vector2(6.75, 0.5), new THREE.Vector2(6.9, 0.42), new THREE.Vector2(6.9, 0)]
  add(new THREE.LatheGeometry(curbProfile, 96), paint('#7a1519', 0.03, '#b7a88a', 24))
  for (const [r, y] of [[8, 17], [8, 17.7], [7.3, 17.35]]) add(new THREE.TorusGeometry(r, 0.06, 5, 72).rotateX(Math.PI / 2), black).position.y = y
  const strut = keep(new THREE.CylinderGeometry(0.035, 0.035, 1, 4))
  const struts = new THREE.InstancedMesh(strut, new THREE.MeshBasicMaterial({ color: 0x050202 }), 72)
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, a, i % 2 ? 0.7 : -0.7))
    m.setPosition(Math.sin(a) * 7.8, 17.35, Math.cos(a) * 7.8)
    struts.setMatrixAt(i, m)
  }
  struts.frustumCulled = false
  scene.add(struts)

  /* ---- Posters ---- */
  const events = data.events.slice(0, MAX_POSTERS)
  const posterGeometry = keep(new THREE.PlaneGeometry(3.55, 5, 16, 14))
  const posters = events.map((e, i) => {
    const a = posterAngle(i, events.length)
    const map = texture(drawPoster(e, i, fonts, null))
    const uniforms = { uMap: { value: map }, uFront: { value: 0 }, uPhase: { value: i * 1.7 }, uSway: sway }
    const group = new THREE.Group()
    const mesh = new THREE.Mesh(posterGeometry, material(S.POSTER_VERT, S.POSTER_FRAG, uniforms, { side: THREE.DoubleSide }))
    mesh.frustumCulled = false
    group.add(mesh)
    for (const x of [-1.4, 1.4]) add(new THREE.CylinderGeometry(0.02, 0.02, 13, 4), black, group).position.set(x, 9, -0.1)
    group.position.set(-Math.sin(a) * ROOM.ring, 4, -Math.cos(a) * ROOM.ring)
    group.rotation.y = a
    scene.add(group)
    if (e.image)
      void loadImage(e.image).then((img) => {
        if (!img || gone) return
        map.image = drawPoster(e, i, fonts, img)
        map.needsUpdate = true
        wake()
      })
    return { group, uniforms }
  })

  /* ---- Stage ---- */
  const stage = new THREE.Group()
  stage.position.set(0, 0, ROOM.stageZ)
  scene.add(stage)
  add(new THREE.BoxGeometry(15, 1.3, 6), paint('#160c0c', 0.02), stage).position.y = 0.65
  add(new THREE.BoxGeometry(4.6, 1.25, 1.2), paint('#6e1418', 0.04, '#1a0b0b', 11), stage).position.set(0, 1.92, 1.6)
  add(new THREE.BoxGeometry(4.9, 0.1, 1.4), black, stage).position.set(0, 2.58, 1.6)
  for (const x of [-1.5, 0, 1.5]) add(new THREE.BoxGeometry(x ? 1.1 : 0.8, 0.16, 0.85), paint('#0a0606'), stage).position.set(x, 2.7, 1.6)
  for (const x of [-6, 6]) for (const y of [0, 1, 2]) add(new THREE.BoxGeometry(1.7, 1.55, 1.5), paint('#120a0a', 0.02), stage).position.set(x, 2.1 + y * 1.6, 0.4)
  data.residents.slice(0, 3).forEach((dj, i, all) => {
    const x = (i - (all.length - 1) / 2) * 3.25
    const map = texture(drawScreen(dj, fonts, null))
    const m = add(new THREE.PlaneGeometry(2.95, 4.42), material(S.SURFACE_VERT, S.SCREEN_FRAG, { uMap: { value: map }, uPhase: { value: i * 2.1 } }), stage)
    m.position.set(x, 5.5 + (i % 2 ? 0.5 : 0), -1 + (i % 2 ? 0 : 0.5))
    m.rotation.y = -x * 0.075
    if (dj.image)
      void loadImage(dj.image).then((img) => {
        if (!img || gone) return
        map.image = drawScreen(dj, fonts, img)
        map.needsUpdate = true
        wake()
      })
  })

  /* ---- Crowd ---- */
  const quad = keep(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0))
  const crowdGeometry = keep(new THREE.InstancedBufferGeometry())
  crowdGeometry.index = quad.index
  crowdGeometry.setAttribute('position', quad.getAttribute('position'))
  {
    const rnd = seeded(7)
    const spots = new Float32Array(q.crowd * 4)
    // Furthest first, so nearer people cover the ones behind.
    const people = Array.from({ length: q.crowd }, () => [(rnd() - 0.5) * 21, -0.35 - rnd() * 0.25, -12.4 + rnd() * 6.2, rnd() * 100]).sort((a, b) => a[2] - b[2])
    people.forEach((p, i) => spots.set(p, i * 4))
    crowdGeometry.setAttribute('aSpot', new THREE.InstancedBufferAttribute(spots, 4))
  }
  const crowd = new THREE.Mesh(crowdGeometry, material(S.CROWD_VERT, S.CROWD_FRAG, { uSway: sway }, { side: THREE.DoubleSide }))
  crowd.frustumCulled = false
  scene.add(crowd)

  /* ---- Beams ---- */
  const beamCount = q.beams + 1
  const beamQuad = keep(new THREE.BufferGeometry())
  {
    const pos: number[] = []
    const idx: number[] = []
    for (let i = 0; i <= 12; i++) pos.push(-1, i / 12, 0, 1, i / 12, 0)
    for (let i = 0; i < 12; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    beamQuad.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    beamQuad.setIndex(idx)
  }
  const beamGeometry = keep(new THREE.InstancedBufferGeometry())
  beamGeometry.index = beamQuad.index
  beamGeometry.setAttribute('position', beamQuad.getAttribute('position'))
  const beam = { aOrigin: new Float32Array(beamCount * 3), aDir: new Float32Array(beamCount * 3), aTint: new Float32Array(beamCount * 3), aSize: new Float32Array(beamCount * 2), aPower: new Float32Array(beamCount) }
  for (let i = 0; i < q.beams; i++) {
    // Half hang from the rig, half stand on the stage and point up and out.
    const onStage = i % 2 === 1
    const n = Math.floor(i / 2)
    const per = Math.ceil(q.beams / 2)
    const a = ((n + 0.5) / per) * Math.PI * 2
    beam.aOrigin.set(onStage ? [((n + 0.5) / per - 0.5) * 17, 1.6, ROOM.stageZ - 1.5] : [Math.sin(a) * 8, 16.9, Math.cos(a) * 8], i * 3)
    beam.aTint.set(n % 3 === 1 ? [1, 0.55, 0.3] : [1, 0.06, 0.045], i * 3)
    beam.aSize.set(onStage ? [3.6, 32] : [3.2, 21], i * 2)
  }
  beam.aTint.set([1, 0.78, 0.52], q.beams * 3)
  beam.aSize.set([2.4, 24], q.beams * 2)
  for (const [name, array] of Object.entries(beam)) {
    const attr = new THREE.InstancedBufferAttribute(array, array.length / beamCount)
    attr.setUsage(THREE.DynamicDrawUsage)
    beamGeometry.setAttribute(name, attr)
  }
  const beams = new THREE.Mesh(beamGeometry, material(S.BEAM_VERT, S.BEAM_FRAG, {}, { ...glow, side: THREE.DoubleSide }))
  beams.frustumCulled = false
  beams.renderOrder = 5
  scene.add(beams)

  /* ---- Mirror ball ---- */
  const tileHomes: number[] = []
  for (let r = 0; r < q.tiles; r++) {
    const lat = ((r + 0.5) / q.tiles - 0.5) * Math.PI
    const n = Math.max(3, Math.round(q.tiles * 2 * Math.cos(lat)))
    for (let i = 0; i < n; i++) {
      const lon = ((i + (r % 2) * 0.5) / n) * Math.PI * 2
      tileHomes.push(Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon))
    }
  }
  const tiles = tileHomes.length / 3
  const ballGeometry = keep(new THREE.InstancedBufferGeometry())
  const tileQuad = keep(new THREE.PlaneGeometry(1, 1))
  ballGeometry.index = tileQuad.index
  ballGeometry.setAttribute('position', tileQuad.getAttribute('position'))
  ballGeometry.setAttribute('aHome', new THREE.InstancedBufferAttribute(new Float32Array(tileHomes), 3))
  const seeds = new Float32Array(tiles)
  const photoOf = new Float32Array(tiles).fill(-1)
  const goals = new THREE.InstancedBufferAttribute(new Float32Array(tiles * 3), 3)
  {
    const rnd = seeded(11)
    for (let i = 0; i < tiles; i++) seeds[i] = rnd()
  }
  const photoTiles = Array.from({ length: PHOTOS }, (_, n) => Math.floor(((n * 7 + 3) % PHOTOS) * (tiles / PHOTOS) + 5) % tiles)
  ballGeometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1))
  const photoAttr = new THREE.InstancedBufferAttribute(photoOf, 1)
  ballGeometry.setAttribute('aPhoto', photoAttr)
  ballGeometry.setAttribute('aGoal', goals)
  const ballUniforms = {
    uBurst: { value: 0 },
    uTile: { value: ((Math.PI * ROOM.ballRadius) / q.tiles) * 0.94 },
    uR: { value: ROOM.ballRadius },
    uFace: { value: new THREE.Matrix4() },
    uPhoto: { value: new THREE.Vector2(1.6, 1.6) },
    uAtlas: { value: null as THREE.Texture | null },
    uGrid: { value: GRID },
  }
  const ball = new THREE.Mesh(ballGeometry, material(S.BALL_VERT, S.BALL_FRAG, ballUniforms, { side: THREE.DoubleSide }))
  ball.frustumCulled = false
  scene.add(ball)
  const core = add(new THREE.SphereGeometry(ROOM.ballRadius * 0.97, 32, 20), new THREE.MeshBasicMaterial({ color: 0x030101 }))
  core.position.set(...ROOM.ball)
  const wire = add(new THREE.CylinderGeometry(0.035, 0.035, 9, 5), black)
  let sheetAsked = false
  let photosIn = 0
  const loadPhotos = () => {
    if (sheetAsked || !data.photos.length) return
    sheetAsked = true
    void photoSheet(data.photos, GRID, q.bulbs > 6000 ? 512 : 384).then((sheet) => {
      if (!sheet || gone) return
      ballUniforms.uAtlas.value = texture(sheet)
      photoTiles.forEach((t, n) => (photoOf[t] = n))
      photoAttr.needsUpdate = true
      wake()
    })
  }

  /* ---- Bulbs ---- */
  const held = Math.floor(q.bulbs * 0.34)
  const free = q.bulbs - held
  const formations = new Map<Formation, THREE.BufferAttribute>()
  const text = (lines: { text: string; size: number }[]) => lettering(lines, fonts, 0.05)
  /** After the entrance, a third of the bulbs stay up as the tent's own strings. The rest perform. */
  const make = (id: Formation): Bulbs => {
    if (id === 'sign')
      return build(q.bulbs, (put, left) => {
        const [x, y, z] = SIGN.at
        const edge = 150
        frame(put, edge, [x, y, z + 0.32], boardW + 0.34, boardH + 0.34, 0, 0.17)
        board(put, signMask, Math.min(620, left()), [x, y, z + 0.02], SIGN.width)
      })
    if (id === 'arch') return build(q.bulbs, (put) => arch(put, 520))
    return build(q.bulbs, (put) => {
      tentStrings(put, held)
      if (id === 'tent') {
        for (let r = 0; r < RIBS; r++) {
          // Strings from the rig up to the crown and out to the walls.
          const a = (r / RIBS) * Math.PI * 2 + 0.11
          const n = Math.min(44, Math.floor(free / RIBS))
          for (let i = 0; i < n; i++) {
            const t = i / n
            const rad = 7.8 + (ROOM.radius - 1.5 - 7.8) * t
            put(Math.sin(a) * rad, 17.3 - 8.6 * t - Math.sin(t * Math.PI) * 2.6, Math.cos(a) * rad, 0.12)
          }
        }
      } else if (id === 'posters') {
        const each = Math.floor((free * 0.8) / Math.max(1, events.length))
        events.forEach((_, i) => {
          const a = posterAngle(i, events.length)
          frame(put, Math.min(each, 120), [-Math.sin(a) * (ROOM.ring - 0.12), 4, -Math.cos(a) * (ROOM.ring - 0.12)], 3.85, 5.3, a, 0.15)
        })
        for (let i = 0; i < 420; i++) {
          const a = (i / 420) * Math.PI * 2
          put(Math.sin(a) * 6.5, 0.62, Math.cos(a) * 6.5, 0.1)
        }
      } else if (id === 'rays') {
        rays(put, Math.min(free - 60, 2600))
        frame(put, 60, [0, 1.92, ROOM.stageZ + 2.25], 4.5, 1.15, 0, 0.12)
      } else if (id === 'halo') halo(put, Math.min(free, 1500))
      else if (id === 'star') star(put, Math.min(free, 620))
      else if (id.startsWith('date:')) {
        const [day, month] = id.slice(5).split('|')
        board(put, text([{ text: day, size: 1.6 }, { text: month, size: 0.62 }]), Math.min(free, 1500), [0, 8, -4], day.length > 1 ? 6.4 : 4.6, 0)
      } else if (id.startsWith('word:') && id.length > 5) {
        const yaw = goal.shot.yaw
        board(put, text([{ text: id.slice(5), size: 1 }]), Math.min(free, 1400), [0, 7.2, 0], Math.min(9.6, 2.1 * (id.length - 5) + 0.6), yaw)
      }
    })
  }
  const formation = (id: Formation, key: string = id) => {
    let a = formations.get(key as Formation)
    if (!a) formations.set(key as Formation, (a = new THREE.BufferAttribute(make(id), 4)))
    return a
  }
  const bulbUniforms = { uMix: { value: 0 }, uPx: { value: 1 }, uTwinkle: sway, uDust: { value: 1 }, uTime: light.uTime }
  const bulbGeometry = keep(new THREE.BufferGeometry())
  bulbGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(q.bulbs * 3), 3))
  {
    const rnd = seeded(3)
    bulbGeometry.setAttribute('aSeed', new THREE.BufferAttribute(Float32Array.from({ length: q.bulbs }, rnd), 1))
  }
  const bulbs = new THREE.Points(bulbGeometry, keep(new THREE.ShaderMaterial({ vertexShader: S.BULB_VERT, fragmentShader: S.BULB_FRAG, uniforms: bulbUniforms, ...glow })))
  bulbs.frustumCulled = false
  bulbs.renderOrder = 6
  scene.add(bulbs)

  /* ---- Film: glow, grain, lens ---- */
  const target = (samples = 0) => keep(new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples, depthBuffer: samples >= 0 }))
  const main = target(q.samples)
  const [nearA, nearB, wideA, wideB] = [target(), target(), target(), target()]
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const filmScene = new THREE.Scene()
  const screen = new THREE.Mesh(keep(new THREE.PlaneGeometry(2, 2)))
  screen.frustumCulled = false
  filmScene.add(screen)
  const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
    keep(new THREE.ShaderMaterial({ vertexShader: S.QUAD_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false }))
  const small = { uTex: { value: null as THREE.Texture | null }, uStep: { value: new THREE.Vector2() } }
  const bright = pass(S.BRIGHT_FRAG, small)
  const blur = pass(S.BLUR_FRAG, small)
  const filmUniforms = { uTex: { value: main.texture }, uNear: { value: nearA.texture }, uWide: { value: wideA.texture }, uTime: light.uTime, uRush: { value: 0 }, uAspect: { value: 1 } }
  const film = pass(S.FILM_FRAG, filmUniforms)
  const run = (mat: THREE.ShaderMaterial, from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget | null, x: number, y: number) => {
    if (mat !== film) {
      small.uTex.value = from.texture
      small.uStep.value.set(x / from.width, y / from.height)
    }
    screen.material = mat
    renderer.setRenderTarget(to)
    renderer.render(filmScene, flat)
  }

  /* ---- Moving through the room ---- */
  const journey = homeJourney(data)
  const last = chapters(data).length - 1
  let home = true
  let place: Keyframe = journey[0]
  let wantU = 0
  let u = 0
  let still = false
  let running = true
  let gone = false
  let started = false
  let ratio = q.pixelRatio
  const mouse = { x: 0, y: 0, sx: 0, sy: 0 }

  const goal: { shot: Shot; state: RoomState } = { shot: journey[0].shot, state: { ...journey[0].state } }
  // Where the camera is now. Off the home page it glides from here to the new place.
  let flight: { from: { shot: Shot; state: RoomState; bulbs: THREE.BufferAttribute }; t: number } | null = null
  let shown: { shot: Shot; state: RoomState } = goal
  let bulbsNow = formation('sign')

  const setBulbs = (from: THREE.BufferAttribute, to: THREE.BufferAttribute, mix: number) => {
    if (bulbGeometry.getAttribute('aFrom') !== from) bulbGeometry.setAttribute('aFrom', from)
    if (bulbGeometry.getAttribute('aTo') !== to) bulbGeometry.setAttribute('aTo', to)
    bulbUniforms.uMix.value = mix
    bulbsNow = mix > 0.5 ? to : from
  }

  const resize = () => {
    const w = canvas.clientWidth || 1
    const h = canvas.clientHeight || 1
    renderer.setPixelRatio(ratio)
    renderer.setSize(w, h, false)
    const [pw, ph] = [Math.round(w * ratio), Math.round(h * ratio)]
    main.setSize(pw, ph)
    for (const [t, d] of [[nearA, 3], [nearB, 3], [wideA, 12], [wideB, 12]] as const) t.setSize(Math.max(2, Math.round(pw / d)), Math.max(2, Math.round(ph / d)))
    mirrorTarget.setSize(Math.max(2, Math.round(pw / 3)), Math.max(2, Math.round(ph / 3)))
    camera.aspect = w / h
    camera.fov = camera.aspect < 1 ? 64 : 50
    filmUniforms.uAspect.value = camera.aspect
    // The photos spread to fill the part of the screen the ball chapter leaves free.
    const portrait = camera.aspect < 1
    const [cols, rows, spanX, spanY] = portrait ? [3, 5, 5.6, 9.4] : [5, 3, 8.6, 6.2]
    ballUniforms.uPhoto.value.setScalar(portrait ? 1.55 : 1.45)
    photoTiles.forEach((t, n) => {
      const extra = n >= cols * rows
      const [cx, cy] = [n % cols, Math.floor(n / cols)]
      const j = (k: number) => seeds[(t + k) % tiles] - 0.5
      goals.setXYZ(t, extra ? 0 : ((cx + 0.5) / cols - 0.5) * spanX + j(1) * 0.7, extra ? spanY : ((cy + 0.5) / rows - 0.5) * spanY + j(2) * 0.7, 1.6 + j(3) * 2.4)
    })
    goals.needsUpdate = true
    wake()
  }

  const eye = new THREE.Vector3()
  const look = new THREE.Vector3()
  const lastEye = new THREE.Vector3()
  const ray = new THREE.Vector3()

  const aim = (shot: Shot, dt: number) => {
    const area = frameFor(shot.layout, camera.aspect)
    const d = distanceFor(shot, area, camera.aspect, camera.fov)
    const yaw = shot.yaw - mouse.sx * 0.07
    const pitch = shot.pitch + mouse.sy * 0.035
    look.set(...shot.target)
    eye.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(d).add(look)
    eye.y = Math.max(0.7, eye.y)
    camera.position.copy(eye)
    camera.lookAt(look)
    const jump = dt <= 0 || Number.isNaN(shift.x)
    const k = 1 - Math.exp(-dt * 3)
    shift.x = jump ? area.x : shift.x + (area.x - shift.x) * k
    shift.y = jump ? area.y : shift.y + (area.y - shift.y) * k
    const [w, h] = [canvas.clientWidth || 1, canvas.clientHeight || 1]
    camera.setViewOffset(w, h, -shift.x * w, shift.y * h, w, h)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    return d
  }
  const shift = { x: 0, y: 0 }

  const drawMirror = () => {
    // The same view reflected in the floor: flip the camera under it and drop what's below.
    mirrorCamera.copy(camera, false)
    mirrorCamera.matrixAutoUpdate = false
    const flip = new THREE.Matrix4().makeScale(1, -1, 1)
    mirrorCamera.matrixWorld.copy(flip).multiply(camera.matrixWorld).multiply(flip)
    mirrorCamera.matrixWorldInverse.copy(mirrorCamera.matrixWorld).invert()
    mirrorCamera.matrixWorldAutoUpdate = false
    // Flipping up and down in view space too keeps triangles the right way round.
    mirrorCamera.projectionMatrix.copy(camera.projectionMatrix).multiply(flip)
    mirrorCamera.projectionMatrixInverse.copy(mirrorCamera.projectionMatrix).invert()
    floor.visible = false
    renderer.setRenderTarget(mirrorTarget)
    renderer.render(scene, mirrorCamera)
    floor.visible = true
  }

  const draw = (dt: number) => {
    const time = light.uTime.value
    // Which arrangement, and how far through it.
    let bulbMix: [THREE.BufferAttribute, THREE.BufferAttribute, number]
    if (home) {
      const pose = poseAt(u, journey)
      goal.shot = pose.shot
      goal.state = pose.state
      const next = journey.find((k) => k.at > u)
      // On the way in, the bulbs only leave the sign once the curtain has opened.
      bulbMix = [formation(pose.from.formation), formation(pose.to.formation), pose.from.formation === pose.to.formation ? 0 : pose.t]
      if (next && u > last - 2.6) loadPhotos()
    } else {
      goal.shot = place.shot
      goal.state = place.state
      const f = formation(place.formation, `${place.formation}@${place.shot.yaw}`)
      bulbMix = [f, f, 1]
    }
    if (flight) {
      flight.t = still ? 1 : Math.min(1, flight.t + dt / 2.1)
      const e = flight.t < 0.5 ? 4 * flight.t ** 3 : 1 - (-2 * flight.t + 2) ** 3 / 2
      const between = poseAt(e, [
        { at: 0, shot: flight.from.shot, state: flight.from.state, formation: 'tent' },
        { at: 1, shot: goal.shot, state: goal.state, formation: 'tent' },
      ])
      // poseAt eases again, which gives the flight its slow start and landing.
      shown = { shot: between.shot, state: between.state }
      setBulbs(flight.from.bulbs, bulbMix[2] > 0.5 ? bulbMix[1] : bulbMix[0], flight.t)
      if (flight.t >= 1) flight = null
    } else {
      shown = goal
      setBulbs(...bulbMix)
    }
    const { shot, state } = shown
    const d = aim(shot, started ? dt : -1)

    // Behind the camera's back, the entrance would block the view of the room from the far side.
    entrance.visible = camera.position.z > 20
    open.value = state.curtain
    // Its glow leaves with its bulbs.
    signLit.value = 1 - Math.min(0.85, state.curtain * 2)
    // The board is hoisted out of the way as the curtain opens.
    const lift = Math.min(1, state.curtain * 1.7)
    sign.position.y = SIGN.at[1] + lift * lift * 13
    const ballY = ROOM.ball[1] + state.hoist * 16
    light.uBallPos.value.y = core.position.y = ballY
    wire.position.y = ballY + ROOM.ballRadius + 4.5
    light.uBall.value = state.ball * (1 - state.burst * 0.4)
    light.uWash.value = state.wash
    light.uStage.value = state.stage * (0.85 + 0.15 * Math.sin(time * 6.4) * (still ? 0 : 1))
    light.uSpin.value = time * 0.12
    // The ball stays whole until its photos have arrived, then opens at its own pace.
    if (ballUniforms.uAtlas.value) photosIn = still ? 1 : Math.min(1, photosIn + dt / 1.2)
    ballUniforms.uBurst.value = state.burst * photosIn
    ballUniforms.uFace.value.copy(camera.matrixWorld)
    core.visible = ballUniforms.uBurst.value < 0.02
    crowd.visible = camera.position.z < 12 && camera.position.y < 14 && camera.position.z > -9

    posters.forEach((p, i) => {
      const up = 1 - Math.min(1, Math.max(0, state.posters * 1.5 - i * 0.08))
      p.group.position.y = 4 + up * up * 15
      p.group.visible = up < 0.98
      const facing = Math.cos(shot.yaw - posterAngle(i, posters.length))
      p.uniforms.uFront.value = Math.max(0, facing) ** 8
    })

    // Follow spot: points wherever the visitor does.
    ray.set(mouse.sx, mouse.sy, 0.5).unproject(camera).sub(camera.position).normalize().multiplyScalar(d).add(camera.position)
    light.uSpotDir.value.copy(ray).sub(light.uSpotPos.value).normalize()
    light.uSpotOn.value = camera.position.z > 27 ? 0.5 : 0.9
    for (let i = 0; i < q.beams; i++) {
      const onStage = i % 2 === 1
      const p = time * (0.28 + (i % 3) * 0.05) + i * 1.9
      const [x, y, z] = onStage ? [Math.sin(p) * 0.75, 0.75 + Math.sin(p * 0.7) * 0.25, 0.75] : [Math.sin(p) * 0.55, -1, Math.cos(p * 0.8) * 0.55]
      const n = Math.hypot(x, y, z)
      beam.aDir.set([x / n, y / n, z / n], i * 3)
      beam.aPower[i] = (onStage ? Math.max(state.stage * 0.75, state.beams * 0.32) : state.beams * 0.42) * (camera.position.z > 27 ? 0.35 : 1)
    }
    beam.aOrigin.set(light.uSpotPos.value.toArray(), q.beams * 3)
    beam.aDir.set(light.uSpotDir.value.toArray(), q.beams * 3)
    beam.aPower[q.beams] = camera.position.z > 27 ? 0 : 0.16
    for (const name of ['aOrigin', 'aDir', 'aPower']) beamGeometry.getAttribute(name).needsUpdate = true

    bulbUniforms.uPx.value = (canvas.clientHeight * ratio) / (2 * Math.tan((camera.fov * Math.PI) / 360))
    const speed = started && dt > 0 && !Number.isNaN(lastEye.x) ? lastEye.distanceTo(camera.position) / dt : 0
    lastEye.copy(camera.position)
    filmUniforms.uRush.value += ((still ? 0 : Math.min(1, Math.max(0, speed - 7) / 34)) - filmUniforms.uRush.value) * 0.12

    floorUniforms.uScreen.value.set(main.width, main.height)
    if (floorUniforms.uMirrorOn.value) drawMirror()
    renderer.setRenderTarget(main)
    renderer.render(scene, camera)
    run(bright, main, nearA, 1, 1)
    run(blur, nearA, nearB, 1, 0)
    run(blur, nearB, nearA, 0, 1)
    run(blur, nearA, wideA, 1, 1)
    run(blur, wideA, wideB, 1.6, 0)
    run(blur, wideB, wideA, 0, 1.6)
    run(film, main, null, 0, 0)
    if (!started) {
      started = true
      opts.onReady()
    }
  }

  let frameId = 0
  let before = 0
  const easeOff = pacer()
  const settle = () => {
    u = wantU
    mouse.sx = mouse.sy = 0
  }
  const advance = (dt: number) => {
    light.uTime.value += dt
    u += (wantU - u) * (1 - Math.exp(-dt * 5))
    if (Math.abs(wantU - u) < 0.0005) u = wantU
    const k = 1 - Math.exp(-dt * 4)
    mouse.sx += (mouse.x - mouse.sx) * k
    mouse.sy += (mouse.y - mouse.sy) * k
    draw(dt)
  }
  const tick = (now: number) => {
    frameId = 0
    if (gone || !running) return
    const ms = before ? now - before : 16
    before = now
    if (still) {
      settle()
      draw(0)
    } else {
      if (!opts.force && easeOff(ms)) {
        // First drop the floor's reflection, then sharpness.
        if (floorUniforms.uMirrorOn.value) floorUniforms.uMirrorOn.value = 0
        else {
          ratio = Math.max(0.75, ratio * 0.72)
          resize()
        }
      }
      advance(Math.min(0.05, ms / 1000))
    }
    // Standing still, it only draws again when something changes.
    if (!still) frameId = requestAnimationFrame(tick)
  }
  const wake = () => {
    if (!frameId && !gone && running) frameId = requestAnimationFrame(tick)
  }

  await renderer.compileAsync(scene, camera)
  resize()
  const lost = (e: Event) => e.preventDefault()
  canvas.addEventListener('webglcontextlost', lost)

  return {
    goTo(pathname) {
      const nowHome = pathname === '/'
      const nextPlace = nowHome ? journey[0] : placeFor(pathname, data)
      if (started && !(nowHome && home)) flight = { from: { shot: shown.shot, state: shown.state, bulbs: bulbsNow }, t: 0 }
      home = nowHome
      place = nextPlace
      goal.shot = place.shot
      if (pathname === '/gallery') loadPhotos()
      wake()
    },
    scrollTo(next) {
      wantU = next
      if (!started) u = next
      wake()
    },
    pointer(x, y) {
      mouse.x = x
      mouse.y = y
    },
    resize,
    setStill(next) {
      still = next
      sway.value = next ? 0 : 1
      wake()
    },
    setRunning(next) {
      running = next
      before = 0
      wake()
    },
    step(seconds, finish) {
      if (finish) {
        u = wantU
        flight = null
        shift.x = shift.y = NaN
        lastEye.setScalar(NaN)
        filmUniforms.uRush.value = 0
        if (ballUniforms.uAtlas.value) photosIn = 1
      }
      advance(seconds)
    },
    dispose() {
      gone = true
      cancelAnimationFrame(frameId)
      canvas.removeEventListener('webglcontextlost', lost)
      junk.reverse().forEach((j) => j.dispose())
    },
  }
}
