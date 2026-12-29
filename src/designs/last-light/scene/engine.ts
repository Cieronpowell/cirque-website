import * as THREE from 'three'

import { smooth, track } from '../timeline'
import { lin } from './glsl'
import { makeClub, type Act } from './club'
import { makeMountains, type View } from './mountains'
import { makePost } from './post'
import { makeSnow } from './snow'
import { makeStreet, type StreetSign } from './street'
import type { Terrain } from './terrain'

export type NightOptions = {
  terrain: Terrain
  /** The display font's real family name, for lettering drawn in the scene. */
  font: string
  /** Signs in the village, and who plays: drawn on the walls, with real links laid over them. */
  signs: StreetSign[]
  acts: Act[]
  /** Phones get a lighter scene. */
  light: boolean
}

export type Night = ReturnType<typeof makeNight>

/** One night, drawn. The page tells it where the scroll is; it draws that moment. */
export function makeNight(canvas: HTMLCanvasElement, { terrain, font, signs, acts, light }: NightOptions) {
  THREE.ColorManagement.enabled = false
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false })
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace
  renderer.toneMapping = THREE.NoToneMapping
  renderer.autoClear = false

  let width = 1
  let height = 1
  let ratio = 1
  const portrait = canvas.clientWidth < canvas.clientHeight
  const post = makePost(renderer, light ? 2 : 4)
  const camera = new THREE.PerspectiveCamera(40, 1, 0.02, 80)
  const mountains = makeMountains(terrain, { font, segments: light ? 300 : 480, portrait })
  camera.add(mountains.chairs.group)
  mountains.scene.add(camera)

  // The real view up from the village, painted once and hung behind the street.
  const backdrop = new THREE.WebGLRenderTarget(1024, 768, { type: THREE.HalfFloatType })
  {
    const cam = new THREE.PerspectiveCamera(46, 4 / 3, 0.02, 80)
    cam.position.set(-0.95, 1.12, -5.6)
    cam.lookAt(-0.75, 1.62, -1)
    mountains.update(0.93, 0, 900)
    mountains.fromVillage()
    renderer.setRenderTarget(backdrop)
    renderer.setClearColor(0x000000, 1)
    renderer.clear()
    renderer.render(mountains.scene, cam)
    renderer.setRenderTarget(null)
  }
  const street = makeStreet({ font, signs, backdrop: backdrop.texture, light, portrait })
  const club = makeClub({ font, acts, light, portrait })
  const walk = new THREE.PerspectiveCamera(50, 1, 0.1, 260)

  const farSnow = makeSnow(light ? 1400 : 2600, 1.6, 2.4)
  const nearSnow = makeSnow(light ? 900 : 1600, 16, 2.6)
  mountains.scene.add(farSnow.points)
  street.scene.add(nearSnow.points)

  const aim = (cam: THREE.PerspectiveCamera, v: View) => {
    cam.position.copy(v.at)
    cam.up.set(0, 1, 0)
    cam.lookAt(v.look)
    if (v.roll) cam.rotateZ(v.roll)
    if (cam.fov !== v.fov || cam.aspect !== width / height) {
      cam.fov = v.fov
      cam.aspect = width / height
      cam.updateProjectionMatrix()
    }
    cam.updateMatrixWorld()
  }

  const api = {
    renderer,
    street,
    camera: walk,
    get portrait() {
      return portrait
    },
    resize(w: number, h: number, pixelRatio: number) {
      width = w
      height = h
      ratio = pixelRatio
      renderer.setPixelRatio(ratio)
      renderer.setSize(w, h, false)
      post.resize(Math.round(w * ratio), Math.round(h * ratio))
    },
    draw(t: number, time: number) {
      const px = height * ratio
      const set = t < 1 || t >= 4 ? mountains : t < 3 ? street : club
      let cam = camera
      if (set === mountains) {
        mountains.update(t, time, px)
        const v = mountains.view(t)
        mountains.chairs.fit(width / height, v.fov)
        aim(camera, v)
        const s = farSnow.material.uniforms
        s.time.value = time * 0.6
        s.eye.value.copy(camera.position)
        s.size.value = 0.0022 * px
        s.amount.value = track(t, [[0, 0.12], [0.6, 0.3], [0.9, 1], [4, 1], [4.7, 0.6], [5.1, 0.15], [6, 0.05]])
        const dark = t > 3 ? smooth(4.8, 5.3, t) : 1 - smooth(0.3, 0.8, t)
        s.tint.value.set(0.45 + 0.6 * dark, 0.38 + 0.45 * dark, 0.36 + 0.4 * dark)
      } else {
        cam = walk
        aim(walk, set.view(t, time))
        set.update(t, time, px)
        const s = nearSnow.material.uniforms
        s.time.value = time * 0.7
        s.eye.value.copy(walk.position)
        s.size.value = 0.0028 * px
        s.tint.value.set(0.95, 0.72, 0.52)
      }
      const f = post.finish
      // Snow squalls and smoke hide the joins between the sets.
      f.veil.value = Math.max(...[1, 3, 4].map((at) => smooth(at - 0.075, at - 0.004, t) * (1 - smooth(at, at + 0.06, t))))
      f.veilTint.value.fromArray(t < 2 ? lin('#5a4648') : t < 3.5 ? lin('#8a1014', 0.8) : lin('#4d4147'))
      f.flakes.value = t > 2 && t < 3.5 ? 0 : 1
      f.bloom.value = track(t, [[0, 0.75], [0.5, 1], [4.8, 1], [5.4, 0.55], [6, 0.45]])
      renderer.setRenderTarget(post.main)
      renderer.clear()
      renderer.render(set.scene, cam)
      post.render(time)
    },
    dispose() {
      for (const scene of [mountains.scene, street.scene, club.scene])
        scene.traverse((o) => {
          const m = o as THREE.Mesh
          m.geometry?.dispose()
          for (const mat of [m.material].flat().filter(Boolean) as THREE.ShaderMaterial[]) {
            for (const u of Object.values(mat.uniforms ?? {})) if (u.value instanceof THREE.Texture) u.value.dispose()
            mat.dispose()
          }
        })
      backdrop.dispose()
      post.dispose()
      renderer.dispose()
    },
  }
  return api
}
