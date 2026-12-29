import * as THREE from 'three'

import type { Chapter } from '../chapters'
import type { Night } from '../night'
import { cut, CUT, LOOP, type Side } from '../tune'
import { GROOVES, INNER, shotAt, shots, type Shot } from './path'
import { labelPrint, sleevePrint, wordSheet, words, type Fonts } from './print'
import type { Quality } from './quality'
import {
  blurFragment,
  finishFragment,
  labelFragment,
  labelVertex,
  metalFragment,
  metalVertex,
  platterFragment,
  screenVertex,
  skyFragment,
  skyVertex,
  sleeveFragment,
  SLOTS,
  sparkFragment,
  sparkVertex,
  vinylFragment,
  vinylVertex,
} from './shaders'

const TINT = { A: new THREE.Color(1.0, 0.055, 0.05), B: new THREE.Color(0.95, 0.42, 0.12) }

/** What the picture needs to know about the deck each frame. */
export type Turn = { beat: number; label: number; speed: number; pulse: number; steady: number }

/** One strip of points per groove wall. Where each lands on the record is worked out in the shader. */
function vinylShape(points: number) {
  // Lip, bottom, lip, then the flat land up to the next groove.
  const sides = [-0.36, 0, 0.36, 0.64]
  const row = sides.length
  const position = new Float32Array(GROOVES * row * points * 3)
  const index = new Uint32Array(GROOVES * (row - 1) * (points - 1) * 6)
  let v = 0
  let k = 0
  for (let g = 0; g < GROOVES; g++) {
    const first = g * row * points
    for (let s = 0; s < row; s++)
      for (let i = 0; i < points; i++) {
        position[v++] = g
        position[v++] = sides[s]
        position[v++] = i / (points - 1)
      }
    for (let s = 0; s < row - 1; s++)
      for (let i = 0; i < points - 1; i++) {
        const a = first + s * points + i
        const b = a + points
        index.set([a, b, a + 1, b, b + 1, a + 1], k)
        k += 6
      }
  }
  const shape = new THREE.BufferGeometry()
  shape.setAttribute('position', new THREE.BufferAttribute(position, 3))
  shape.setIndex(new THREE.BufferAttribute(index, 1))
  return shape
}

/** What the record is made from: the page's chapters, and photos of past nights. */
export type Pressing = { chapters: Chapter[]; photos: string[] }

/** Seconds of dark between reaching the big night and it landing. */
export const HOLD = 0.4

export function createStage(
  canvas: HTMLCanvasElement,
  { chapters, photos }: Pressing,
  fonts: Fonts,
  quality: Quality,
  /** Called when a photo arrives, so a paused picture can be drawn again. */
  changed = () => {},
) {
  const kinds = chapters.map((c) => c.kind)
  const listed: Night[] = chapters.flatMap((c) =>
    c.night && (c.kind === 'event' || c.kind === 'drop') ? [c.night] : [],
  )
  const [hush, drop, gallery] = (['hush', 'drop', 'photos'] as const).map((k) => kinds.indexOf(k))
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
  })
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace
  renderer.autoClear = false
  // three.js only logs a shader the graphics chip refuses. Without this the page would hide its words for nothing.
  let refused = false
  renderer.debug.onShaderError = () => {
    refused = true
  }
  let ratio = quality.pixelRatio
  let closed = false
  const bin: { dispose(): void }[] = [renderer]
  const keep = <T extends { dispose(): void }>(thing: T) => {
    bin.push(thing)
    return thing
  }

  const cutTexture = (side: Side) => {
    const bytes = Uint8Array.from(cut(side), (v) => Math.round(Math.min(1, v) * 255))
    const t = keep(new THREE.DataTexture(bytes, LOOP * CUT, 1))
    t.magFilter = t.minFilter = THREE.LinearFilter
    t.wrapS = THREE.RepeatWrapping
    t.needsUpdate = true
    return t
  }
  const print = (el: HTMLCanvasElement) => {
    const t = keep(new THREE.CanvasTexture(el))
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
    return t
  }
  const labelSize = Math.min(2048, renderer.capabilities.maxTextureSize)
  const sides = {
    A: { cut: cutTexture('A'), label: print(labelPrint(listed, 'A', fonts, labelSize)) },
    B: { cut: cutTexture('B'), label: print(labelPrint(listed, 'B', fonts, labelSize)) },
  }
  const pressed = words(chapters)
  const sheet = print(wordSheet(pressed, fonts))
  // Smaller copies would bleed the words into each other.
  sheet.generateMipmaps = false
  sheet.minFilter = THREE.LinearFilter

  const shared = {
    uBeat: { value: 0 },
    uNeedle: { value: 200 },
    uTime: { value: 0 },
    uFog: { value: 0.01 },
    uKick: { value: 0 },
    uSnare: { value: 0 },
    uHaze: { value: 1 },
    uBumps: { value: 1 },
    uLamp: { value: 1 },
    uFront: { value: 0 },
    uBurn: { value: 0 },
    uFollow: { value: 1 },
    uCut: { value: sides.A.cut },
    uWords: { value: sheet },
    uWord: { value: Array.from({ length: SLOTS }, () => new THREE.Vector4(0, 1, 1, 0)) },
    uRow: { value: Array.from({ length: SLOTS }, () => new THREE.Vector2(0, 1)) },
    uTint: { value: TINT.A.clone() },
    uTip: { value: new THREE.Vector3() },
    uTipGlow: { value: 0 },
    uPrint: { value: 1 },
  }
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 5000)
  const material = (o: THREE.ShaderMaterialParameters) =>
    keep(new THREE.ShaderMaterial({ ...o, uniforms: { ...shared, ...o.uniforms } }))
  const add = (shape: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D = scene) => {
    const mesh = new THREE.Mesh(keep(shape), m)
    mesh.frustumCulled = false
    to.add(mesh)
    return mesh
  }

  const sky = add(
    new THREE.SphereGeometry(1, 32, 16),
    material({
      vertexShader: skyVertex,
      fragmentShader: skyFragment,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
    }),
  )
  sky.renderOrder = -1
  const bend = {
    uBack: { value: 1 },
    uSpan: { value: 1 },
    uBunch: { value: 1 },
    uDetail: { value: 1 },
  }
  add(
    vinylShape(quality.points),
    material({
      vertexShader: vinylVertex,
      fragmentShader: vinylFragment,
      uniforms: bend,
      side: THREE.DoubleSide,
    }),
  )
  const spin = { uSpin: { value: 0 } }
  const platter = add(
    new THREE.RingGeometry(270, 900, 128, 1),
    material({ vertexShader: labelVertex, fragmentShader: platterFragment, uniforms: spin }),
  )
  platter.rotation.x = -Math.PI / 2
  platter.position.y = -5
  const labelMap = { uMap: { value: sides.A.label } }
  const label = add(
    new THREE.CircleGeometry(INNER + 0.3, 128),
    material({ vertexShader: labelVertex, fragmentShader: labelFragment, uniforms: labelMap }),
  )
  label.rotation.order = 'YXZ'
  label.rotation.x = -Math.PI / 2
  label.position.y = -0.05

  // The arm: everything hangs off the needle's tip, which is the group's origin.
  const arm = new THREE.Group()
  scene.add(arm)
  const metal = (color: string, glass = 0) =>
    material({
      vertexShader: metalVertex,
      fragmentShader: metalFragment,
      uniforms: { uColor: { value: new THREE.Color(color) }, uGlass: { value: glass } },
      side: THREE.DoubleSide,
    })
  const dark = metal('#171113')
  const steel = metal('#5c5150')
  const bone = metal('#8d7f69')
  const diamond = add(
    new THREE.CylinderGeometry(0.21, 0.03, 0.8, 6, 1).toNonIndexed(),
    metal('#a86a50', 1),
    arm,
  )
  diamond.geometry.computeVertexNormals()
  diamond.position.y = 0.4
  const rod = (from: THREE.Vector3, to: THREE.Vector3, a: number, b: number, m: THREE.Material) => {
    const mesh = add(new THREE.CylinderGeometry(b, a, from.distanceTo(to), 20), m, arm)
    mesh.position.copy(from).lerp(to, 0.5)
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize())
    return mesh
  }
  const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
  rod(at(0, 0.7, 0), at(0, 1.04, 0), 0.2, 0.15, steel)
  rod(at(0, 0.9, -0.04), at(0, 4.4, -13), 0.1, 0.36, steel)
  const shell = add(new THREE.BoxGeometry(13, 5, 26), dark, arm)
  shell.position.set(0, 8.4, -23)
  shell.rotation.x = 0.1
  const plate = add(new THREE.BoxGeometry(16, 1.4, 44), bone, arm)
  plate.position.set(0, 12, -27)
  plate.rotation.x = 0.1
  rod(at(0, 13.5, -46), at(34, 24, -150), 3.2, 3.6, steel)
  rod(at(34, 24, -150), at(150, 34, -420), 3.6, 4.2, steel)

  // Photos of past nights, scattered over the record: a few round the middle, the rest further out.
  const pile = new THREE.Group()
  scene.add(pile)
  const sleeves = photos.slice(0, 14).map((url, i) => {
    const inner = i < 5
    const angle = inner ? (i / 5) * Math.PI * 2 : ((i - 4.6) / 9) * Math.PI * 2
    const r = inner ? 72 : 176
    const size = inner ? 82 : 96
    const map: { value: THREE.Texture | null } = { value: null }
    const sleeve = new THREE.Mesh(
      keep(new THREE.PlaneGeometry(size, size)),
      material({
        vertexShader: labelVertex,
        fragmentShader: sleeveFragment,
        uniforms: { uMap: map },
      }),
    )
    sleeve.position.set(Math.cos(angle) * r, 5 + i * 1.6, Math.sin(angle) * r)
    sleeve.rotation.set(-Math.PI / 2, 0, Math.sin(i * 12.9) * 0.45 - angle * 0.12)
    sleeve.visible = false
    pile.add(sleeve)
    const photo = new Image()
    photo.src = url
    photo.decode().then(
      () => {
        if (closed) return
        map.value = print(sleevePrint(photo))
        sleeve.userData.ready = true
        changed()
      },
      // A photo that won't load leaves a gap in the pile.
      () => {},
    )
    return sleeve
  })

  const flecks = 160
  const fleck = new THREE.BufferGeometry()
  fleck.setAttribute(
    'position',
    new THREE.BufferAttribute(
      Float32Array.from(
        { length: flecks * 3 },
        (_, i) => Math.abs(Math.sin(i * 78.233) * 43758.5453) % 1,
      ),
      3,
    ),
  )
  const sparkle = { uSize: { value: 30 }, uRate: { value: 1 }, uLit: { value: 0 } }
  const sparks = new THREE.Points(
    keep(fleck),
    material({
      vertexShader: sparkVertex,
      fragmentShader: sparkFragment,
      uniforms: sparkle,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  )
  sparks.frustumCulled = false
  scene.add(sparks)

  // The picture is drawn off screen, then its bright parts are blurred and laid back over it.
  const target = (samples = 0, depth = false) =>
    keep(
      new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples, depthBuffer: depth }),
    )
  const full = target(quality.samples, true)
  const small = [target(), target()]
  const tiny = [target(), target()]
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const pane = new THREE.Mesh(keep(new THREE.PlaneGeometry(2, 2)))
  pane.frustumCulled = false
  const blur = keep(
    new THREE.ShaderMaterial({
      vertexShader: screenVertex,
      fragmentShader: blurFragment,
      uniforms: {
        uFrom: { value: null },
        uStep: { value: new THREE.Vector2() },
        uCutoff: { value: 0 },
      },
      depthTest: false,
    }),
  )
  const finish = keep(
    new THREE.ShaderMaterial({
      vertexShader: screenVertex,
      fragmentShader: finishFragment,
      depthTest: false,
      uniforms: {
        uFrom: { value: full.texture },
        uGlow: { value: small[1].texture },
        uGlowWide: { value: tiny[1].texture },
        uRush: { value: 0 },
        uFlash: { value: 0 },
        uTime: shared.uTime,
      },
    }),
  )
  const draw = (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) => {
    pane.material = m
    renderer.setRenderTarget(to)
    renderer.render(pane, flat)
  }
  const soften = (
    from: THREE.WebGLRenderTarget,
    [a, b]: THREE.WebGLRenderTarget[],
    cutoff: number,
  ) => {
    const u = blur.uniforms
    u.uFrom.value = from.texture
    u.uStep.value.set(1.2 / a.width, 0)
    u.uCutoff.value = cutoff
    draw(blur, a)
    u.uFrom.value = a.texture
    u.uStep.value.set(0, 1.2 / a.height)
    u.uCutoff.value = 0
    draw(blur, b)
  }

  let path: Shot[] = shots(kinds, 1)
  let upright = false
  let progress = 0
  let shown: Shot = path[0]
  let rush = 0
  let flash = 0
  let lift = 0
  /** Seconds since the big night came on screen, or null when it isn't. */
  let landed: number | null = null
  const pointer = new THREE.Vector2()
  const sway = new THREE.Vector2()
  const D = Math.PI / 180
  const focus = new THREE.Vector3()
  const arms = new THREE.Vector3()
  const cuts = { A: cut('A'), B: cut('B') }
  let side: Side = 'A'

  const levels = (beat: number) => {
    const c = cuts[side]
    const k = (Math.floor(beat * CUT) % (LOOP * CUT)) * 4
    return { kick: c[k], snare: c[k + 1], hat: c[k + 2], bass: c[k + 3] }
  }

  const place = (time: number, still: boolean) => {
    const s = shown
    const drift = still ? 0 : 1
    const a = s.ahead / s.needle
    const out = s.at * s.needle
    focus.set(out * Math.cos(a), s.up, -out * Math.sin(a))
    const yaw = (s.yaw + drift * (Math.sin(time * 0.23) * 2.2 + sway.x * 5)) * D
    const pitch = Math.max(1.5, s.pitch + drift * (Math.sin(time * 0.31) * 0.9 - sway.y * 2.5)) * D
    camera.position.set(
      focus.x + s.far * Math.cos(pitch) * Math.sin(yaw),
      focus.y + s.far * Math.sin(pitch),
      focus.z + s.far * Math.cos(pitch) * Math.cos(yaw),
    )
    camera.up.set(0, 1, 0)
    camera.lookAt(focus)
    camera.rotateZ((s.roll + drift * Math.sin(time * 0.17) * 0.8) * D)
    camera.fov = s.fov
    camera.near = s.far * 0.02
    camera.far = s.far * 0.02 * 60000
    camera.updateProjectionMatrix()
    // Slides the whole picture sideways or up, like a lens on rails, so it stays square to the words.
    camera.projectionMatrix.elements[8] = -s.shift[0]
    camera.projectionMatrix.elements[9] = -s.shift[1]
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  }

  return {
    /** Which chapter we're at, with the part after the point saying how far to the next. */
    go(to: number) {
      progress = to
    },
    point(x: number, y: number) {
      pointer.set(x, y)
    },
    flip(to: Side) {
      side = to
      shared.uCut.value = sides[to].cut
      labelMap.uMap.value = sides[to].label
      shared.uTint.value.copy(TINT[to])
      flash = 0.9
    },
    ease() {
      ratio *= 0.8
      this.resize()
    },
    resize() {
      const w = canvas.clientWidth || 1
      const h = canvas.clientHeight || 1
      renderer.setPixelRatio(ratio)
      renderer.setSize(w, h, false)
      const [W, H] = [Math.round(w * ratio), Math.round(h * ratio)]
      full.setSize(W, H)
      for (const t of small) t.setSize(Math.ceil(W / 4), Math.ceil(H / 4))
      for (const t of tiny) t.setSize(Math.ceil(W / 16), Math.ceil(H / 16))
      camera.aspect = w / h
      path = shots(kinds, w / h)
      upright = w < h
      sparkle.uSize.value = H * 0.075
    },
    draw(turn: Turn, time: number, dt: number, still = false) {
      const before = shown.far
      shown = shotAt(path, progress)
      sway.lerp(pointer, 1 - Math.exp(-dt * 3))
      const level = levels(turn.beat)
      const live = still ? 0 : turn.pulse
      shared.uTime.value = still ? 0 : time
      shared.uBeat.value = turn.beat
      shared.uKick.value = level.kick * live
      shared.uFollow.value = still ? 1 : turn.steady
      shared.uSnare.value = level.snare * live
      shared.uNeedle.value = shown.needle
      // Always see about the same share of the way ahead, whatever the scale.
      shared.uFog.value = 1 / (shown.far * (shown.far < 20 ? 5.2 : 4))
      bend.uBack.value = shown.back
      bend.uSpan.value = shown.span
      bend.uBunch.value = shown.bunch
      // From high above, bumps this small would only show as flicker.
      shared.uBumps.value = 1 - THREE.MathUtils.smoothstep(shown.far, 250, 500)
      bend.uDetail.value = shown.far < 40 ? 1 : 0

      // The big night: a held breath in the dark, then it lands and the record turns white from the needle out.
      const here = drop >= 0 && progress > drop - 0.45 && progress < drop + 1.55
      if (!here) landed = null
      else if (landed === null) landed = 0
      else {
        const before = landed
        landed += dt
        if (before < HOLD && landed >= HOLD && !still) flash = 0.7
      }
      const since = still && here ? 9 : (landed ?? 0) - HOLD
      const surge = since < 0 ? 0 : 1 - Math.exp(-4 * since) * Math.cos(9 * since)
      const wave = here
        ? Math.min(900, Math.max(0, since) * 330)
        : shared.uFront.value * Math.exp(-dt * 7)
      shared.uFront.value = still ? (here ? 900 : 0) : wave
      shared.uBurn.value = here && !still && since > 0 ? 1 : 0
      const dark = here
        ? since < 0
          ? 1
          : 0
        : hush < 0
          ? 0
          : 1 - THREE.MathUtils.smoothstep(Math.abs(progress - hush), 0.3, 0.8)
      const lamp = 1 - 0.93 * dark
      shared.uLamp.value =
        still || lamp > shared.uLamp.value + 0.5
          ? lamp
          : THREE.MathUtils.lerp(shared.uLamp.value, lamp, 1 - Math.exp(-dt * 9))
      if (here && since > 0) shared.uKick.value *= 1.5

      sleeves.forEach((s, i) => {
        const out =
          1 -
          THREE.MathUtils.smoothstep(
            Math.abs(progress - gallery),
            0.35 + (i % 5) * 0.05,
            0.75 + (i % 5) * 0.05,
          )
        s.visible = out > 0.01 && s.userData.ready
        s.scale.setScalar(Math.max(0.01, out))
      })
      pile.rotation.y = -turn.label * 0.4

      // The nearest few words, rising out of the record as they come up.
      const near = pressed
        .map((w, i) => ({ w, i, tall: upright ? w.tall : 1 }))
        .map((n) => ({ ...n, away: n.w.track + n.w.offset * n.tall - shown.track }))
        .sort((a, b) => Math.abs(a.away) - Math.abs(b.away))
      for (let i = 0; i < SLOTS; i++) {
        const slot = shared.uWord.value[i]
        const n = near[i]
        if (!n) {
          slot.w = 0
          continue
        }
        const risen = 1 - THREE.MathUtils.smoothstep(Math.abs(n.away), 55, 115)
        slot.set(
          n.away,
          n.w.width / 2,
          (n.w.height * n.tall) / 2,
          n.w.chapter === drop ? risen * surge * (1 + 0.3 * shared.uKick.value) : risen,
        )
        shared.uRow.value[i].set(n.i, 1 / pressed.length)
      }

      // The needle rides the groove, thrown about by whatever is cut there.
      const kick = still
        ? 0
        : level.bass * 0.05 * Math.sin(turn.beat * Math.PI * 4) +
          level.snare * 0.06 * Math.sin(turn.beat * Math.PI * 16)
      lift += ((turn.speed < -2 ? 1 : 0) - lift) * (1 - Math.exp(-dt * 6))
      const up = 1 - shown.arm + lift * 0.12
      arms.set(shown.needle, -0.72 - level.kick * 0.1, 0)
      arm.position
        .copy(arms)
        .add(
          focus.set(
            Math.floor(shown.needle) + 0.5 - shown.needle + kick + up * 260,
            up * 420,
            up * -160,
          ),
        )
      arm.rotation.z = kick * 1.4
      shared.uTip.value.copy(arm.position)
      const contact = Math.max(0, 1 - up * 30)
      shared.uTipGlow.value = contact * (0.5 + 1.8 * level.snare * live + 1.1 * level.kick * live)
      sparkle.uLit.value = contact * live * (0.25 + level.snare + 0.4 * level.hat)
      sparkle.uRate.value = 0.5 + Math.min(2, Math.abs(turn.speed)) * 0.6

      label.rotation.y = -turn.label
      spin.uSpin.value = turn.label
      const dive = dt > 0 ? Math.abs(Math.log(shown.far / before)) / dt : 0
      const hurry = still
        ? 0
        : Math.min(1, dive * 0.16 + Math.max(0, Math.abs(turn.speed) - 1.6) * 0.14)
      rush += (hurry - rush) * (1 - Math.exp(-dt * 7))
      flash *= Math.exp(-dt * 6)
      finish.uniforms.uRush.value = rush
      finish.uniforms.uFlash.value = still ? 0 : flash

      place(time, still)
      renderer.setRenderTarget(full)
      renderer.clear()
      renderer.render(scene, camera)
      soften(full, small, 0.62)
      soften(small[1], tiny, 0)
      draw(finish, null)
      if (refused) throw new Error("This device can't draw the record")
    },
    close() {
      closed = true
      for (const thing of bin.reverse()) thing.dispose()
    },
  }
}
export type Stage = ReturnType<typeof createStage>
