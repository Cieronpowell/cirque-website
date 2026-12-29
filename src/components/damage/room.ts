import * as THREE from 'three'

import type { Layout } from '@/lib/damage/layout'
import { glowMaterial, type RoomUniforms } from './materials'
import { crowdTexture, djTexture, neonTexture } from './textures'

const PLAIN = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }'

/** The party behind the wall. Until the wall is hit only its glow is drawn, leaking between the bricks. */
export class Party {
  readonly group = new THREE.Group()
  private inside = new THREE.Group()
  private crowds: { mesh: THREE.Mesh; y: number; phase: number }[] = []
  private beams: { mesh: THREE.Mesh; phase: number; lean: number }[] = []
  private neon: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>
  readonly open = { value: 0 }

  constructor(room: RoomUniforms, layout: Layout) {
    const { width, height } = layout.view
    const far = 14
    const span = Math.max(width, 12) * 2.3
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(span, height * 2.1),
      glowMaterial(
        { uTime: room.uTime, uBeat: room.uBeat, uOpen: this.open, uShape: { value: new THREE.Vector2(span, height * 2.1) } },
        PLAIN,
        /* glsl */ `
        uniform float uTime, uBeat, uOpen; uniform vec2 uShape; varying vec2 vUv;
        void main(){
          vec2 p = (vUv-vec2(.5,.40))*uShape; float r = length(p); float a = atan(p.y,p.x);
          float rays = smoothstep(-.15,.35,sin(a*14.+uTime*.12));
          float haze = dFbm(p*.16+vec2(uTime*.12,uTime*.05));
          vec3 col = mix(vec3(.75,.035,.03), vec3(1.,.30,.10), exp(-r*.22)) * (.10+.55*rays) * exp(-r*.085);
          col += vec3(1.,.62,.34)*exp(-r*.42)*(.8+uBeat*.8);
          col *= (.45+.95*haze)*(.75+.5*uBeat)*mix(1.5,1.25,uOpen);
          gl_FragColor = vec4(col,1.);
        }`,
      ),
    )
    glow.position.set(0, height * 0.52, -far)
    this.group.add(glow, this.inside)
    this.inside.visible = false

    // Crowd, back to front. The front rows are bigger and blacker.
    const shades = [0x4a0d0d, 0x260607, 0x0b0303]
    shades.forEach((colour, i) => {
      const map = crowdTexture(11 + i * 37)
      const tall = 4.6 + i * 1.3
      const wide = span * (1 - i * 0.14)
      map.repeat.set(wide / (tall * 2), 1)
      map.offset.x = i * 0.37
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wide, tall), new THREE.MeshBasicMaterial({ map, color: colour, transparent: true, depthWrite: false }))
      // The drawing is black, so its shape comes from alpha and its shade from here.
      mesh.material.onBeforeCompile = (s) => {
        s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.a *= texture2D(map, vMapUv).a;')
      }
      const y = tall * 0.36 - i * 0.4
      mesh.position.set(0, y, -9.5 + i * 2.7)
      mesh.renderOrder = 4 + i
      this.crowds.push({ mesh, y, phase: i * 2.1 })
      this.inside.add(mesh)
    })

    const dj = new THREE.Mesh(new THREE.PlaneGeometry(10, 5), new THREE.MeshBasicMaterial({ map: djTexture(), color: 0xffffff, transparent: true, depthWrite: false }))
    dj.position.set(0, 5.1, -11.4)
    dj.renderOrder = 3
    this.inside.add(dj)

    const sign = layout.tall ? Math.min(9.4, width * 1.25) : 11
    this.neon = new THREE.Mesh(
      new THREE.PlaneGeometry(sign, sign / 4),
      new THREE.MeshBasicMaterial({ map: neonTexture('You’re in'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    )
    this.neon.position.set(0, layout.tall ? 10.1 : 9.1, -10.5)
    this.neon.renderOrder = 8
    this.inside.add(this.neon)

    const colours = [new THREE.Color(1, 0.1, 0.07), new THREE.Color(1, 0.62, 0.36), new THREE.Color(1, 0.08, 0.26)]
    const count = layout.tall ? 8 : 12
    for (let i = 0; i < count; i++) {
      const plane = new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0)
      const mesh = new THREE.Mesh(
        plane,
        glowMaterial(
          { uTime: room.uTime, uBeat: room.uBeat, uColour: { value: colours[i % 3] }, uSeed: { value: i } },
          PLAIN,
          /* glsl */ `
          uniform float uTime, uBeat, uSeed; uniform vec3 uColour; varying vec2 vUv;
          void main(){
            float along = 1.-vUv.y; float half_ = .02+along*.46; float x = abs(vUv.x-.5)/half_;
            float edge = 1.-smoothstep(.0,1.,x);
            float smoke = .45+.9*dNoise(vec2(vUv.x*4.+uSeed, along*7.-uTime*.5));
            gl_FragColor = vec4(uColour*edge*edge*smoke*pow(1.-along,1.25)*(.6+uBeat*.5), 1.);
          }`,
        ),
      )
      mesh.scale.set(5.5, height * 1.35, 1)
      const side = (i / (count - 1)) * 2 - 1
      mesh.position.set(side * width * 0.62, height * 1.08, -10 + (i % 4) * 2.2)
      mesh.renderOrder = 9
      this.beams.push({ mesh, phase: i * 1.7, lean: side * 0.5 })
      this.inside.add(mesh)
    }
  }

  reveal() {
    this.inside.visible = true
  }

  update(time: number, beat: number) {
    for (const { mesh, y, phase } of this.crowds) mesh.position.y = y + beat * 0.2 + Math.sin(time * 1.3 + phase) * 0.06
    for (const { mesh, phase, lean } of this.beams) mesh.rotation.z = lean + Math.sin(time * 0.75 + phase) * 0.42
    // The tube flickers as it warms up.
    const on = this.open.value
    this.neon.material.opacity = on < 0.99 ? on * (Math.sin(time * 47) > -0.2 ? 1 : 0.25) : 0.92 + beat * 0.08
  }
}
