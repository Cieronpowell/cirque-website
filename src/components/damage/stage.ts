import type RAPIER_NS from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'

import { NO_DAMAGE, nextStage, type Damage, type Stage } from '@/lib/damage/bill'
import type { DamageEvent } from '@/lib/damage/events'
import { shatterPane } from '@/lib/damage/glass'
import { BRICK_DEPTH, layoutFor, SIGN_DEPTH, type Box, type Layout } from '@/lib/damage/layout'
import { aimFor, launch, pullDepth, pullStrength, rebound, stepBall, type Ball, type Vec } from '@/lib/damage/swing'
import { Dust, Splinters } from './bits'
import { letterBulbs, letterShapes, mirrorBall, roomReflections, shardGeometry } from './build'
import { brickMaterial, lensShader, limited, lit, roomUniforms, signMaterial } from './materials'
import { Party } from './room'
import type { Sound } from './sound'
import { loadFonts, posterTexture } from './textures'

type Rapier = typeof RAPIER_NS
type Body = RAPIER_NS.RigidBody
type Piece = { letter: number; id: number; home: THREE.Vector3; hull: Float32Array; radius: number; attached: boolean; body?: Body; matrix: THREE.Matrix4; heat: number }
type Bulb = { piece: Piece; offset: THREE.Vector3; lit: boolean; phase: number; size: number }
type Brick = { home: Box; attached: boolean; body?: Body }
type Case = { box: Box; group: THREE.Group; glass: THREE.Mesh; smashed: boolean; drop: number; fall: number; body?: Body }

/** The physics engine starts once: starting it again breaks every room already using it. */
let physics: Promise<Rapier> | undefined
const loadPhysics = () =>
  (physics ??= import('@dimforge/rapier3d-compat').then(async ({ default: R }) => {
    await R.init()
    return R
  }))

/** Where an opened poster is on screen, so a real link can sit over it. */
export type PosterLink = { index: number; left: number; top: number; width: number; height: number }
export type StageState = { stage: Stage; damage: Damage; posters: PosterLink[]; aiming: boolean }

const GRAVITY = -24
const FOV = 46
const BPM = 126

/** The playable homepage: draws the room, runs the physics and keeps score. Knows nothing about React. */
export class DamageStage {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 120)
  private composer!: EffectComposer
  private bloom!: UnrealBloomPass
  private lens!: ShaderPass
  private room = roomUniforms()
  private world!: RAPIER_NS.World
  private layout!: Layout
  private distance = 20

  private pieces: Piece[] = []
  private signMesh!: THREE.BatchedMesh
  private bulbs: Bulb[] = []
  private bulbMesh!: THREE.InstancedMesh
  private bricks: Brick[] = []
  private brickMesh!: THREE.InstancedMesh
  private wallBody?: Body
  private cases: Case[] = []
  private shards: { mesh: THREE.Mesh; body: Body }[] = []
  private party!: Party
  private dust = new Dust()
  private splinters!: Splinters
  private signGlow = new THREE.PointLight(0xff7a2c, 10, 30, 1.5)
  private partyLight = new THREE.PointLight(0xff3a20, 0, 60, 1.2)
  private key = new THREE.SpotLight(0xffd2a4, 300, 80, 0.7, 0.85, 1.6)

  private ball: Ball = { at: { x: 0, y: 0, z: 0 }, speed: { x: 0, y: 0, z: 0 }, flying: false }
  private rest: Vec = { x: 0, y: 0, z: 0 }
  private ballGroup = new THREE.Group()
  private ballBody!: Body
  private chain!: THREE.InstancedMesh
  private aimRing!: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  private spin = 0
  private strength = 0
  private target: { x: number; y: number } | null = null
  private windUp: { left: number; from: Vec; to: Vec; target: { x: number; y: number }; strength: number } | null = null
  private pull: { id: number; from: THREE.Vector2 } | null = null
  private press: { id: number; x: number; y: number } | null = null

  private stage: Stage = 'sign'
  private damage: Damage = { ...NO_DAMAGE, letters: [] }
  private wallHits = 0
  private started = false
  private later: { at: number; run: () => void }[] = []
  private time = 0
  private speedOfTime = 1
  private kick = 0
  private flash = 0
  private shake = 0
  private open = 0
  private openTo = 0
  private frame = 0
  private last = 0
  private slowFrames = 0
  private quality: number
  private running = false
  private gone = false
  /** Set when the visitor asks for less motion: nothing moves until they swing. */
  calm = false

  private constructor(
    private canvas: HTMLCanvasElement,
    private events: DamageEvent[],
    private R: Rapier,
    private sound: Sound,
    private onChange: (state: StageState) => void,
    /** Called if even the plainest drawing is a slideshow, before anything has been hit. */
    private tooSlow: () => void,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05
    this.quality = Math.min(window.devicePixelRatio || 1, 2)
  }

  /** Null if the page moved on while loading. Two rooms must never share one canvas, so that is checked before drawing starts. */
  static async create(canvas: HTMLCanvasElement, events: DamageEvent[], sound: Sound, onChange: (state: StageState) => void, tooSlow: () => void, left: () => boolean) {
    const [R] = await Promise.all([loadPhysics(), loadFonts()])
    if (left()) return null
    const stage = new DamageStage(canvas, events, R, sound, onChange, tooSlow)
    await stage.build()
    return stage
  }

  // ---------------------------------------------------------------- building

  private async build() {
    const { clientWidth, clientHeight } = this.canvas
    this.layout = layoutFor(clientWidth / Math.max(1, clientHeight), this.events.length)
    const { view, ball } = this.layout
    this.world = new this.R.World({ x: 0, y: GRAVITY, z: 0 })
    this.scene.background = new THREE.Color(0x050202)
    this.scene.environment = roomReflections(this.renderer)
    this.scene.environmentIntensity = 0.35

    this.key.position.set(-view.width * 0.45, view.height * 0.95, 17)
    this.key.target.position.set(0, view.height * 0.38, 0)
    this.key.castShadow = true
    this.key.shadow.mapSize.setScalar(this.layout.tall ? 1024 : 2048)
    this.key.shadow.radius = 4
    this.key.shadow.bias = -0.0006
    this.key.shadow.normalBias = 0.05
    this.key.shadow.camera.near = 4
    this.key.shadow.camera.far = 50
    this.signGlow.position.set(0, view.height * 0.45, 3.4)
    this.partyLight.position.set(0, view.height * 0.5, -5)
    const red = new THREE.DirectionalLight(0xff2418, 0.85)
    red.position.set(9, 5, 7)
    this.scene.add(this.key, this.key.target, this.signGlow, this.partyLight, red, new THREE.HemisphereLight(0x5a1512, 0x100304, 0.7))

    this.party = new Party(this.room, this.layout)
    this.scene.add(this.party.group)
    this.buildFloor()
    this.buildWall()
    this.buildSign()
    this.buildBall(ball.radius)
    const glassy = new THREE.MeshStandardMaterial({ color: 0xcfc3b4, metalness: 1, roughness: 0.12, envMapIntensity: 1.6, side: THREE.DoubleSide })
    this.splinters = new Splinters(glassy)
    this.scene.add(this.splinters.mesh, this.dust.points)
    await this.buildCases()

    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 })
    this.composer = new EffectComposer(this.renderer, target)
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.55, 1)
    this.composer.addPass(this.bloom)
    this.composer.addPass(new OutputPass())
    this.lens = new ShaderPass(lensShader)
    this.composer.addPass(this.lens)
    this.resize()
    this.advance(0)
    this.emit()
  }

  private buildFloor() {
    const { width } = this.layout.view
    const wide = width * 2.4
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(wide, 40).rotateX(-Math.PI / 2),
      lit(new THREE.MeshStandardMaterial({ color: 0x1a0a09, roughness: 0.32, metalness: 0.35, envMapIntensity: 0.5 }), this.room, {
        colour: 'diffuseColor.rgb *= .35+1.1*dFbm(vRoom.xz*.8); ',
      }),
    )
    floor.receiveShadow = true
    this.scene.add(floor)
    const body = this.world.createRigidBody(this.R.RigidBodyDesc.fixed())
    this.world.createCollider(this.R.ColliderDesc.cuboid(width * 0.9, 1, 20).setTranslation(0, -1, 0).setFriction(0.9), body)
    // Keeps rubble from rolling into the viewer's lap.
    this.world.createCollider(this.R.ColliderDesc.cuboid(width * 2, 3, 0.2).setTranslation(0, 3, 6.2).setFriction(0.2), body)
  }

  private buildWall() {
    const boxes = this.layout.bricks
    const { width, height } = boxes[0]
    const geometry = new THREE.BoxGeometry(width - 0.05, height - 0.05, BRICK_DEPTH)
    geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: boxes.length * 2 }, () => Math.random()), 2))
    this.brickMesh = new THREE.InstancedMesh(geometry, brickMaterial(this.room), boxes.length)
    this.brickMesh.castShadow = this.brickMesh.receiveShadow = true
    this.brickMesh.frustumCulled = false
    const m = new THREE.Object3D()
    this.bricks = boxes.map((home, i) => {
      m.position.set(home.x, home.y, -BRICK_DEPTH / 2 + (Math.random() - 0.5) * 0.09)
      m.updateMatrix()
      this.brickMesh.setMatrixAt(i, m.matrix)
      return { home, attached: true }
    })
    this.scene.add(this.brickMesh)
    this.wallBody = this.world.createRigidBody(this.R.RigidBodyDesc.fixed())
    this.world.createCollider(this.R.ColliderDesc.cuboid(this.layout.view.width, 20, 0.4).setTranslation(0, 20, -0.4), this.wallBody)
  }

  private buildSign() {
    const shapes = this.layout.sign.map((l) => letterShapes(l))
    const all = shapes.flat()
    const corners = all.reduce((n, s) => n + s.geometry.attributes.position.count, 0)
    this.signMesh = new THREE.BatchedMesh(all.length, corners, 0, signMaterial(this.room))
    this.signMesh.castShadow = this.signMesh.receiveShadow = true
    this.signMesh.frustumCulled = false
    shapes.forEach((parts, letter) =>
      parts.forEach((s) => {
        const id = this.signMesh.addInstance(this.signMesh.addGeometry(s.geometry))
        const matrix = new THREE.Matrix4().setPosition(s.home)
        this.signMesh.setMatrixAt(id, matrix)
        this.signMesh.setColorAt(id, new THREE.Color(0, 0, 0))
        this.pieces.push({ letter, id, home: s.home, hull: s.hull, radius: s.radius, attached: true, matrix, heat: 0 })
        s.geometry.dispose()
      }),
    )
    this.scene.add(this.signMesh)

    this.layout.sign.forEach((l, letter) => {
      const own = this.pieces.filter((p) => p.letter === letter)
      letterBulbs(l).forEach((at, i) => {
        // Small letters get smaller bulbs, and fewer of them.
        const small = l.scaleY < 2
        if (small && i % 2) return
        const piece = own.reduce((best, p) => (Math.hypot(p.home.x - at.x, p.home.y - at.y) < Math.hypot(best.home.x - at.x, best.home.y - at.y) ? p : best))
        this.bulbs.push({ piece, offset: new THREE.Vector3(at.x - piece.home.x, at.y - piece.home.y, SIGN_DEPTH / 2 + 0.05), lit: true, phase: i + letter * 2, size: small ? 0.6 : 1 })
      })
    })
    this.bulbMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(this.layout.tall ? 0.105 : 0.115, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), this.bulbs.length)
    this.bulbMesh.frustumCulled = false
    this.scene.add(this.bulbMesh)
  }

  private buildBall(radius: number) {
    const mirrors = new THREE.Mesh(mirrorBall(radius), limited(new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.07, envMapIntensity: 2.9 })))
    const core = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.985, 40, 24), new THREE.MeshStandardMaterial({ color: 0x0a0606, roughness: 0.7 }))
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.16, radius * 0.24, radius * 0.24, 20), new THREE.MeshStandardMaterial({ color: 0x8a7458, metalness: 1, roughness: 0.35 }))
    cap.position.y = radius * 1.06
    core.castShadow = true
    this.ballGroup.add(mirrors, core)
    this.scene.add(this.ballGroup)
    const { x, y, z } = this.layout.ball
    this.rest = { x, y, z }
    this.ball.at = { ...this.rest }
    this.ballBody = this.world.createRigidBody(this.R.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z))
    this.world.createCollider(this.R.ColliderDesc.ball(radius).setFriction(0.3).setRestitution(0.3), this.ballBody)

    const link = new THREE.TorusGeometry(0.13, 0.042, 6, 14).scale(0.72, 1.25, 1)
    this.chain = new THREE.InstancedMesh(link, new THREE.MeshStandardMaterial({ color: 0x9b8468, metalness: 1, roughness: 0.3, envMapIntensity: 1.6 }), 110)
    this.chain.frustumCulled = false
    this.chain.castShadow = true
    this.scene.add(this.chain)

    this.aimRing = new THREE.Mesh(
      new THREE.PlaneGeometry(5.4, 5.4),
      new THREE.ShaderMaterial({
        uniforms: { uOn: { value: 0 }, uTime: this.room.uTime },
        vertexShader: 'varying vec2 vUv; void main(){ vUv=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader:
          'uniform float uOn,uTime; varying vec2 vUv; void main(){ float r=length(vUv); float ring=smoothstep(.05,.0,abs(r-(.62+.03*sin(uTime*9.)))); float spot=exp(-r*r*5.)*.3; gl_FragColor=vec4(vec3(1.,.72,.42)*(ring*.95+spot)*uOn,1.); }',
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    )
    this.aimRing.renderOrder = 30
    this.scene.add(this.aimRing)
  }

  private async buildCases() {
    const frame = new THREE.MeshStandardMaterial({ color: 0x2a0d0c, metalness: 0.75, roughness: 0.35, envMapIntensity: 0.9 })
    const dark = lit(new THREE.MeshStandardMaterial({ color: 0x0c0606, metalness: 0.25, roughness: 0.38, envMapIntensity: 1.1, transparent: true, opacity: 0.8 }), this.room)
    this.cases = await Promise.all(
      this.layout.cases.map(async (box, i) => {
        const group = new THREE.Group()
        const poster = new THREE.Mesh(new THREE.PlaneGeometry(box.width - 0.3, box.height - 0.3), new THREE.MeshBasicMaterial({ map: await posterTexture(this.events[i], box.width - 0.3, box.height - 0.3) }))
        poster.position.z = 0.2
        poster.material.color.setScalar(0.32)
        const back = new THREE.Mesh(new THREE.BoxGeometry(box.width, box.height, 0.3), frame)
        for (const side of [-1, 1]) {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(box.width + 0.1, 0.22, 0.75), frame)
          bar.position.set(0, (side * box.height) / 2, 0.24)
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, box.height + 0.1, 0.75), frame)
          post.position.set((side * box.width) / 2, 0, 0.24)
          bar.castShadow = post.castShadow = true
          group.add(bar, post)
        }
        const glass = new THREE.Mesh(new THREE.BoxGeometry(box.width - 0.2, box.height - 0.2, 0.06), dark)
        glass.position.z = 0.5
        group.add(back, poster, glass)
        group.visible = false
        this.scene.add(group)
        return { box, group, glass, smashed: false, drop: 24 + i * 3, fall: 0 }
      }),
    )
  }

  // ---------------------------------------------------------------- hits

  private hit(point: Vec, strength: number) {
    this.damage.swings++
    this.damage.hardest = Math.max(this.damage.hardest, strength)
    this.speedOfTime = 0.05
    this.kick = 0.5 + strength * 0.9
    this.shake = 0.25 + strength * 0.45
    this.dust.spark(point, 26 + Math.round(strength * 34), 7 + strength * 7)
    this.dust.puff(point, 16, 3)
    navigator.vibrate?.(Math.round(20 + strength * 50))
    if (this.stage === 'sign') this.hitSign(point, strength)
    else if (this.stage === 'cases') this.hitCase(point, strength)
    else if (this.stage === 'wall') this.hitWall(point, strength)
    this.emit()
  }

  private loosen(piece: Piece, point: Vec, strength: number) {
    piece.attached = false
    piece.heat = 1
    const spin = () => (Math.random() - 0.5) * 9
    const away = new THREE.Vector3(piece.home.x - point.x, piece.home.y - point.y, 0)
    const near = Math.exp(-away.length() * 0.35)
    away.normalize().multiplyScalar((2 + 9 * strength) * near + Math.random() * 1.5)
    const p = new THREE.Vector3()
    const q = new THREE.Quaternion()
    piece.matrix.decompose(p, q, new THREE.Vector3())
    piece.body = this.world.createRigidBody(
      this.R.RigidBodyDesc.dynamic()
        .setTranslation(p.x, p.y, p.z + 0.02)
        .setRotation(q)
        .setLinvel(away.x, away.y + 1.5 * near, near * (3 + 9 * strength * Math.random()))
        .setAngvel({ x: spin() * (0.3 + near), y: spin() * (0.3 + near), z: spin() * 0.5 }),
    )
    const shape = this.R.ColliderDesc.convexHull(piece.hull) ?? this.R.ColliderDesc.ball(piece.radius * 0.6)
    this.world.createCollider(shape.setFriction(0.75).setRestitution(0.18).setDensity(1), piece.body)
    for (const b of this.bulbs) {
      if (b.piece !== piece || !b.lit) continue
      b.lit = false
      this.damage.bulbs++
      this.dust.spark({ x: p.x + b.offset.x, y: p.y + b.offset.y, z: 1 }, 5, 5)
    }
  }

  private hitSign(point: Vec, strength: number) {
    this.sound.hit('sign', strength)
    const reach = (this.layout.tall ? 1.35 : 1.5) + strength * 1.75
    const nudge = new THREE.Matrix4()
    for (const p of this.pieces) {
      if (!p.attached) continue
      const far = Math.hypot(p.home.x - point.x, p.home.y - point.y)
      if (far < reach) this.loosen(p, point, strength)
      else if (far < reach * 1.9) {
        // Close, but still hanging on: the cracks open up and glow.
        const give = 1 - (far - reach) / (reach * 0.9)
        p.heat = Math.max(p.heat, 0.35 + give * 0.65)
        const sway = (n: number) => (Math.random() - 0.5) * n * give
        nudge.makeRotationFromEuler(new THREE.Euler(sway(0.2), sway(0.2), sway(0.13)))
        nudge.setPosition(p.home.x + sway(0.13), p.home.y + sway(0.13), p.home.z + Math.random() * 0.2 * give)
        p.matrix.copy(nudge)
        this.signMesh.setMatrixAt(p.id, p.matrix)
      }
    }
    this.splinters.burst(point, 46, 9)
    this.countLetters(point, strength)
    if (this.pieces.filter((p) => p.attached).length < this.pieces.length * 0.36) {
      this.after(0.35, () => {
        for (const p of this.pieces) if (p.attached) this.loosen(p, { ...point, y: -4 }, 0.15)
        this.countLetters(point, 0)
        this.kick = 0.6
        this.sound.hit('sign', 0.8)
        this.emit()
      })
      this.after(1.7, () => this.go('sign'))
    }
  }

  /** A letter with more than half of it gone can't hold on, and counts as down once nothing is left. */
  private countLetters(point: Vec, strength: number) {
    this.damage.letters = []
    this.layout.sign.forEach((l, i) => {
      const own = this.pieces.filter((p) => p.letter === i)
      const left = own.filter((p) => p.attached)
      if (left.length && left.length < own.length * 0.55 && strength) {
        this.after(0.25 + Math.random() * 0.3, () => {
          for (const p of left) if (p.attached) this.loosen(p, point, 0.1)
          this.countLetters(point, 0)
          this.emit()
        })
      }
      if (!left.length) this.damage.letters.push(l.char)
    })
  }

  private hitCase(point: Vec, strength: number) {
    const near = (c: Case) => Math.hypot(Math.max(0, Math.abs(point.x - c.box.x) - c.box.width / 2), Math.max(0, Math.abs(point.y - c.box.y) - c.box.height / 2))
    const target = this.cases.filter((c) => !c.smashed && near(c) < 1.2).sort((a, b) => near(a) - near(b))[0]
    if (!target) return this.sound.hit('wall', strength * 0.5)
    this.sound.hit('glass', strength)
    target.smashed = true
    this.damage.panes++
    const { box } = target
    const at = {
      x: Math.max(box.x - box.width / 2 + 0.3, Math.min(box.x + box.width / 2 - 0.3, point.x)),
      y: Math.max(box.y - box.height / 2 + 0.3, Math.min(box.y + box.height / 2 - 0.3, point.y)),
    }
    target.glass.visible = false
    const material = target.glass.material as THREE.Material
    for (const shape of shatterPane({ ...box, width: box.width - 0.2, height: box.height - 0.2 }, at)) {
      const s = shardGeometry(shape, 0.06)
      const mesh = new THREE.Mesh(s.geometry, material)
      mesh.castShadow = true
      const [dx, dy] = [s.x - at.x, s.y - at.y]
      const near = Math.exp(-Math.hypot(dx, dy) * 0.5)
      const wild = () => (Math.random() - 0.5) * 12 * (0.25 + near)
      const body = this.world.createRigidBody(
        this.R.RigidBodyDesc.dynamic()
          .setTranslation(s.x, s.y, 0.78)
          .setLinvel(dx * near * 6, dy * near * 6 + 1, 1 + near * (4 + 9 * strength) * (0.5 + Math.random()))
          .setAngvel({ x: wild(), y: wild(), z: wild() * 0.4 }),
      )
      const hull = this.R.ColliderDesc.convexHull(s.hull)
      if (hull) this.world.createCollider(hull.setFriction(0.5).setRestitution(0.25).setDensity(0.6), body)
      this.shards.push({ mesh, body })
      this.scene.add(mesh)
    }
    this.splinters.burst({ x: at.x, y: at.y, z: 1 }, 110, 11, 1)
    const poster = target.group.children.find((c) => c instanceof THREE.Mesh && c.material instanceof THREE.MeshBasicMaterial) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
    poster.material.color.setScalar(1.05)
    if (this.cases.every((c) => c.smashed)) this.after(1.2, () => this.go('cases'))
  }

  private hitWall(point: Vec, strength: number) {
    this.sound.hit('wall', strength)
    this.party.reveal()
    this.wallHits++
    if (this.wallHits === 1) this.freeWall()
    const reach = (this.layout.tall ? 1.7 : 2) + strength * 1.3
    this.bricks.forEach((b) => {
      const far = Math.hypot(b.home.x - point.x, b.home.y - point.y)
      if (b.attached && far < reach * (0.85 + Math.random() * 0.35)) this.pushBrick(b, point, strength)
    })
    for (let i = 0; i < 3; i++) this.dust.puff(point, 26, 5)
    this.openTo = Math.max(this.openTo, 0.3 + this.wallHits * 0.12)
    this.flash = 0.25
    const inView = this.bricks.filter((b) => Math.abs(b.home.x) < this.layout.view.width / 2)
    if (this.wallHits >= 3 || inView.filter((b) => b.attached).length < inView.length * 0.6) {
      this.after(0.3, () => this.collapse(point))
    }
  }

  /** Swaps the one solid wall for bricks that can each come loose, and knocks the poster cases off it. */
  private freeWall() {
    if (this.wallBody) this.world.removeRigidBody(this.wallBody)
    this.wallBody = undefined
    for (const b of this.bricks) {
      b.body = this.world.createRigidBody(this.R.RigidBodyDesc.fixed().setTranslation(b.home.x, b.home.y, -BRICK_DEPTH / 2))
      this.world.createCollider(this.R.ColliderDesc.cuboid(b.home.width / 2 - 0.05, b.home.height / 2 - 0.05, BRICK_DEPTH / 2 - 0.02).setFriction(0.8).setRestitution(0.05).setDensity(1.4), b.body)
    }
    for (const c of this.cases) {
      // Tops tip away from the viewer, so the posters stay readable and don't fall on the lens.
      const spin = (Math.random() - 0.5) * 1.2
      c.body = this.world.createRigidBody(this.R.RigidBodyDesc.dynamic().setTranslation(c.box.x, c.box.y, 0.3).setLinvel(0, 1, 0.8).setAngvel({ x: -0.45, y: 0, z: spin }))
      this.world.createCollider(this.R.ColliderDesc.cuboid(c.box.width / 2, c.box.height / 2, 0.2).setFriction(0.5).setDensity(0.7), c.body)
    }
  }

  private pushBrick(b: Brick, point: Vec, strength: number) {
    if (!b.body) return
    b.attached = false
    this.damage.bricks++
    const [dx, dy] = [b.home.x - point.x, b.home.y - point.y]
    const near = Math.exp(-Math.hypot(dx, dy) * 0.3)
    b.body.setBodyType(this.R.RigidBodyType.Dynamic, true)
    b.body.setLinvel({ x: dx * near * 2.6, y: dy * near * 2 + near * 2.5, z: -(3 + 15 * strength * near) * (0.5 + Math.random() * 0.8) }, true)
    b.body.setAngvel({ x: (Math.random() - 0.5) * 8, y: (Math.random() - 0.5) * 6, z: (Math.random() - 0.5) * 5 }, true)
  }

  private collapse(point: Vec) {
    if (this.openTo === 1) return
    this.openTo = 1
    this.speedOfTime = 0.12
    this.kick = 1.5
    this.flash = 0.75
    this.shake = 1.1
    this.sound.hit('wall', 1)
    const top = this.layout.view.height
    for (const b of this.bricks) {
      if (!b.attached || !b.body) continue
      b.attached = false
      this.damage.bricks++
      const lift = b.home.y / top
      b.body.setBodyType(this.R.RigidBodyType.Dynamic, true)
      // Mostly falls back into the room; some comes our way.
      const z = Math.random() < 0.32 ? 2 + Math.random() * 7 : -2 - Math.random() * 9 * (0.4 + lift)
      b.body.setLinvel({ x: (b.home.x - point.x) * (0.5 + Math.random()), y: -lift * 5 + Math.random() * 3, z }, true)
      b.body.setAngvel({ x: (Math.random() - 0.5) * 7, y: (Math.random() - 0.5) * 7, z: (Math.random() - 0.5) * 7 }, true)
    }
    // The poster cases drop away with the wall, so nothing big is left standing in front of the party.
    for (const c of this.cases) {
      c.body?.collider(0).setSensor(true)
      c.body?.setLinvel({ x: 0, y: -9, z: -2 }, true)
    }
    for (let i = 0; i < 6; i++) this.dust.puff({ x: (Math.random() - 0.5) * this.layout.view.width, y: Math.random() * top * 0.8, z: 0 }, 22, 6)
    this.after(1.1, () => this.go('wall'))
    this.emit()
  }

  /** Moves on from a stage once. Two quick hits can both finish it, and must not skip the next one. */
  private go(from: Stage) {
    if (this.stage !== from) return
    this.stage = nextStage(from, this.cases.length)
    if (this.stage === 'cases') for (const c of this.cases) c.group.visible = true
    if (this.stage === 'inside') {
      // The wrecking ball goes back to its day job.
      const { view, tall } = this.layout
      this.rest = { x: 0, y: view.height * (tall ? 0.75 : 0.72), z: tall ? -2 : -1.5 }
      this.windUp = this.pull = null
      // On its way up it shouldn't carry a poster off with it.
      this.ballBody.setEnabled(false)
    }
    this.emit()
  }

  // ---------------------------------------------------------------- the ball

  /** Swings at a spot on the wall, drawing the ball back first. Used by taps, the button and the keyboard. */
  swingAt(target: { x: number; y: number }, strength = 0.8) {
    if (this.stage === 'inside' || this.openTo === 1 || this.windUp || this.ball.flying || this.pull) return false
    const r = this.reach()
    const spot = { x: Math.max(-r.halfWidth, Math.min(r.halfWidth, target.x)), y: Math.max(0.8, Math.min(r.top, target.y)) }
    const back = { x: this.rest.x - (spot.x - this.rest.x) * 0.22, y: Math.max(1.4, this.rest.y - (spot.y - this.rest.y) * 0.06), z: pullDepth(strength * 0.75, this.rest.z) }
    this.windUp = { left: 0.38, from: { ...this.ball.at }, to: back, target: spot, strength }
    this.start()
    return true
  }

  /** Swings at whatever is left to break. */
  swingAtNext() {
    if (this.stage === 'cases') {
      const c = this.cases.find((c) => !c.smashed)
      return c ? this.swingAt(c.box) : false
    }
    if (this.stage === 'wall') {
      const spots = [0.42, 0.62, 0.3]
      return this.swingAt({ x: [0.5, -1.4, 1.4][this.wallHits % 3], y: this.layout.view.height * spots[this.wallHits % 3] }, 1)
    }
    // The middle of whichever letter has most left.
    const best = this.layout.sign.map((_, i) => this.pieces.filter((p) => p.letter === i && p.attached)).sort((a, b) => b.length - a.length)[0]
    if (!best?.length) return false
    return this.swingAt({ x: best.reduce((s, p) => s + p.home.x, 0) / best.length, y: best.reduce((s, p) => s + p.home.y, 0) / best.length })
  }

  private reach() {
    const { view, tall } = this.layout
    return { halfWidth: Math.min(view.width / 2, 9.4) * 0.92, top: view.height * (tall ? 0.8 : 0.78) }
  }

  private start() {
    this.started = true
  }

  /** Where a point on screen meets the plane at depth z. */
  private at(x: number, y: number, z: number) {
    const r = this.canvas.getBoundingClientRect()
    const ray = new THREE.Vector3(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1, 0.5).unproject(this.camera).sub(this.camera.position)
    return this.camera.position.clone().addScaledVector(ray, (z - this.camera.position.z) / ray.z)
  }

  /** Whether a finger here would grab the ball. A bit bigger than the ball, for thumbs. */
  onBall(x: number, y: number) {
    if (this.stage === 'inside' || this.openTo === 1) return false
    const p = this.at(x, y, this.ball.at.z)
    return Math.hypot(p.x - this.ball.at.x, p.y - this.ball.at.y) < this.layout.ball.radius * 1.4
  }

  pointerDown(e: PointerEvent) {
    if (!this.windUp && !this.ball.flying && this.onBall(e.clientX, e.clientY)) {
      const p = this.at(e.clientX, e.clientY, this.rest.z)
      this.pull = { id: e.pointerId, from: new THREE.Vector2(p.x, p.y) }
      this.canvas.setPointerCapture?.(e.pointerId)
      this.emit()
    } else this.press = { id: e.pointerId, x: e.clientX, y: e.clientY }
  }

  pointerMove(e: PointerEvent) {
    if (this.pull?.id !== e.pointerId) return
    const p = this.at(e.clientX, e.clientY, this.rest.z)
    const [dx, dy] = [p.x - this.pull.from.x, p.y - this.pull.from.y]
    this.strength = pullStrength(dx, dy)
    this.target = this.strength > 0.12 ? aimFor(dx, dy, this.rest, this.reach()) : null
    const z = pullDepth(this.strength, this.rest.z)
    const under = this.at(e.clientX, e.clientY, z)
    this.ball = { at: { x: under.x, y: Math.max(under.y, this.camera.position.y - this.distance * 0.42), z }, speed: { x: 0, y: 0, z: 0 }, flying: false }
  }

  pointerUp(e: PointerEvent) {
    if (this.pull?.id === e.pointerId) {
      this.pull = null
      if (this.target) {
        this.ball = launch(this.ball, { ...this.target, z: this.layout.ball.radius * 0.6 }, this.strength)
        this.start()
      } else this.swingAtNext()
      this.emit()
    } else if (this.press?.id === e.pointerId && Math.hypot(e.clientX - this.press.x, e.clientY - this.press.y) < 12) {
      this.strength = 0.8
      this.swingAt(this.at(e.clientX, e.clientY, 0.6))
    }
    this.press = null
  }

  /** The browser took the touch away, to scroll. Let go without swinging. */
  pointerCancel() {
    const held = this.pull
    this.pull = this.press = this.target = null
    if (held) this.emit()
  }

  private moveBall(dt: number) {
    const radius = this.layout.ball.radius
    if (this.windUp) {
      const w = this.windUp
      w.left -= dt
      const t = 1 - Math.max(0, w.left) / 0.38
      const ease = t * t * (3 - 2 * t)
      for (const k of ['x', 'y', 'z'] as const) this.ball.at[k] = w.from[k] + (w.to[k] - w.from[k]) * ease
      this.target = w.target
      this.strength = w.strength
      if (w.left <= 0) {
        this.windUp = null
        this.ball = launch(this.ball, { ...w.target, z: radius * 0.6 }, w.strength)
      }
    } else if (!this.pull) {
      this.ball = stepBall(this.ball, this.rest, dt)
      if (this.ball.flying) {
        const { x, y, z } = this.ball.at
        const signFront = 0.12 + SIGN_DEPTH
        const onSign = this.stage === 'sign' && this.pieces.some((p) => p.attached && Math.hypot(p.home.x - x, p.home.y - y) < radius * 0.7 + p.radius)
        const front = onSign ? signFront : this.stage === 'cases' ? 0.6 : 0
        if (z <= front + radius * 0.92) {
          this.target = null
          this.ball = rebound(this.ball)
          this.hit({ x, y, z: front + 0.1 }, this.strength)
        }
      } else if (this.stage !== 'inside' && this.ball.at.z < radius + 0.95) {
        this.ball.at.z = radius + 0.95
        this.ball.speed.z = Math.abs(this.ball.speed.z) * 0.4
      }
    }
    const { x, y, z } = this.ball.at
    this.spin += dt * (this.stage === 'inside' ? 0.5 : 0.22)
    this.ballGroup.position.set(x, y, z)
    this.ballGroup.rotation.set(0, this.spin, 0)
    this.ballBody.setNextKinematicTranslation(this.ball.at)
    this.room.uBall.value.set(x, y, z)
    this.room.uTurn.value.setFromMatrix4(new THREE.Matrix4().makeRotationY(-this.spin))

    // The chain hangs from a hook far above, link by link.
    const hook = new THREE.Vector3(this.rest.x, this.layout.view.height * 1.45, this.rest.z)
    const from = new THREE.Vector3(x, y, z)
    const along = hook.clone().sub(from)
    const length = along.length()
    along.normalize()
    const m = new THREE.Object3D()
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along)
    for (let i = 0; i < this.chain.count; i++) {
      const far = radius * 1.02 + i * 0.235
      m.position.copy(from).addScaledVector(along, Math.min(far, length))
      m.quaternion.copy(turn).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), i % 2 ? Math.PI / 2 : 0.2))
      m.scale.setScalar(far < length ? 1 : 0)
      m.updateMatrix()
      this.chain.setMatrixAt(i, m.matrix)
    }
    this.chain.instanceMatrix.needsUpdate = true
  }

  // ---------------------------------------------------------------- every frame

  private after(seconds: number, run: () => void) {
    this.later.push({ at: this.time + seconds, run })
  }

  /** Moves everything on by `real` seconds and draws it. */
  advance(real: number) {
    // Time nearly stops on a hit, then catches up.
    this.speedOfTime += (1 - this.speedOfTime) * (1 - Math.exp(-real * (this.speedOfTime < 0.3 ? 2.6 : 4.5)))
    const dt = real * this.speedOfTime
    this.time += dt
    if (this.started && this.stage !== 'inside' && this.openTo < 1) this.damage.seconds += real
    const due = this.later.filter((l) => l.at <= this.time)
    this.later = this.later.filter((l) => l.at > this.time)
    for (const l of due) l.run()

    const music = (this.time * BPM) / 60
    const beat = this.calm ? 0.3 : Math.exp(-(music % 1) * 4.2)
    this.room.uTime.value = this.calm ? 0 : this.time
    this.room.uBeat.value = beat
    const steps = dt > 0.02 ? 2 : 1
    for (let i = 0; i < steps; i++) {
      this.moveBall(this.calm && !this.busy() ? 0 : dt / steps)
      if (dt > 0) {
        this.world.timestep = dt / steps
        this.world.step()
      }
    }
    this.moveThings(dt, music, beat)

    this.kick *= Math.exp(-real * 5)
    this.flash *= Math.exp(-real * 5)
    this.shake *= Math.exp(-real * 6)
    this.open += (this.openTo - this.open) * (1 - Math.exp(-real * 3.2))
    if (this.openTo === 1 && this.open > 0.985) this.open = 1
    this.party.open.value = this.open
    this.party.update(this.calm ? 0 : this.time, beat)
    this.partyLight.intensity = this.open * (70 + beat * 90)
    const alight = this.bulbs.reduce((n, b) => n + (b.lit ? 1 : 0), 0) / this.bulbs.length
    this.signGlow.intensity = 1 + alight * 4.5
    this.key.intensity = 175 * (1 - this.open * 0.6)
    this.room.uDots.value = this.stage === 'inside' ? 2.2 : 0.85 + beat * 0.25
    const music01 = this.stage === 'sign' ? 0.1 + 0.22 * (1 - alight) : this.stage === 'cases' ? 0.36 + 0.06 * this.damage.panes : 0.55 + this.open * 0.45
    if (this.sound.on) this.sound.openWall(music01)
    this.placeCamera()
    this.lens.uniforms.uKick.value = this.kick
    this.lens.uniforms.uFlash.value = this.flash
    this.lens.uniforms.uTime.value = this.calm ? 0 : this.time
    this.composer.render()
  }

  private busy() {
    return Boolean(this.windUp || this.pull || this.ball.flying || Math.hypot(this.ball.speed.x, this.ball.speed.y, this.ball.speed.z) > 0.05)
  }

  private moveThings(dt: number, music: number, beat: number) {
    const m = new THREE.Matrix4()
    const one = new THREE.Vector3(1, 1, 1)
    const heat = new THREE.Color()
    const move = (body: Body) => m.compose(new THREE.Vector3().copy(body.translation()), new THREE.Quaternion().copy(body.rotation() as THREE.Quaternion), one)
    for (const p of this.pieces) {
      if (p.body) {
        if (!p.body.isSleeping()) this.signMesh.setMatrixAt(p.id, p.matrix.copy(move(p.body)))
        if (p.heat > 0) p.heat = Math.max(0, p.heat - dt * 0.3)
      }
      this.signMesh.setColorAt(p.id, heat.setRGB(p.heat, 0, 0, THREE.LinearSRGBColorSpace))
    }
    const lamp = new THREE.Vector3()
    const colour = new THREE.Color()
    this.bulbs.forEach((b, i) => {
      lamp.copy(b.offset).applyMatrix4(b.piece.matrix)
      this.bulbMesh.setMatrixAt(i, m.makeScale(b.size, b.size, b.size).setPosition(lamp))
      const chase = this.calm || Math.floor(music * 2 + b.phase) % 3 !== 0
      if (b.lit) colour.setRGB(3.2, 1.75, 0.62).multiplyScalar(chase ? 1 : 0.22)
      else colour.setRGB(0.06, 0.03, 0.02)
      this.bulbMesh.setColorAt(i, colour)
    })
    this.bulbMesh.instanceMatrix.needsUpdate = true
    if (this.bulbMesh.instanceColor) this.bulbMesh.instanceColor.needsUpdate = true

    if (!this.wallBody) {
      this.bricks.forEach((b, i) => {
        if (!b.attached && b.body && !b.body.isSleeping()) this.brickMesh.setMatrixAt(i, move(b.body))
      })
      this.brickMesh.instanceMatrix.needsUpdate = true
    }
    for (const s of this.shards) {
      s.mesh.position.copy(s.body.translation())
      s.mesh.quaternion.copy(s.body.rotation() as THREE.Quaternion)
    }
    for (const c of this.cases) {
      if (c.body) {
        c.group.position.copy(c.body.translation())
        c.group.quaternion.copy(c.body.rotation() as THREE.Quaternion)
      } else if (c.group.visible) {
        // Dropped in on a wire, with a bounce.
        c.fall += (-c.drop * 60 - c.fall * 9) * dt
        c.drop += c.fall * dt
        c.group.position.set(c.box.x, c.box.y + c.drop, 0.17)
        c.group.rotation.z = c.drop * 0.006
      }
    }
    this.splinters.update(dt)
    this.dust.update(dt)
    this.aimRing.material.uniforms.uOn.value = this.target ? 1 : 0
    if (this.target) {
      this.aimRing.position.set(this.target.x, this.target.y, 1.2)
      this.aimRing.scale.setScalar(1.15 - this.strength * 0.35 + beat * 0.03)
    }
  }

  private placeCamera() {
    const { view } = this.layout
    const push = this.stage === 'inside' ? this.open : 0
    const wobble = (n: number) => Math.sin(this.time * 61 + n) * this.shake * 0.35
    const drift = this.calm ? 0 : Math.sin(this.time * 0.35) * 0.35
    const goal = new THREE.Vector3(drift - this.ball.at.x * 0.05, view.centreY, this.distance * (1 - push * 0.13))
    this.camera.position.lerp(goal, this.time ? 0.07 : 1)
    const look = this.camera.position.clone()
    this.camera.position.x += wobble(0)
    this.camera.position.y += wobble(2)
    this.camera.lookAt(look.x * 0.55, look.y, -4)
    this.camera.rotation.z += wobble(4) * 0.02
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas
    if (!w || !h) return
    const { view } = this.layout
    this.camera.aspect = w / h
    // Phone browsers hide their address bar as you scroll, so show at least what the layout planned for.
    const tallest = Math.max(view.height, view.width / this.camera.aspect)
    this.distance = tallest / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2))
    this.camera.updateProjectionMatrix()
    this.renderer.setPixelRatio(this.quality)
    this.renderer.setSize(w, h, false)
    this.composer.setPixelRatio(this.quality)
    this.composer.setSize(w, h)
    // Bloom is soft anyway, so work it out at half size.
    this.bloom.setSize((w * this.quality) / 2, (h * this.quality) / 2)
    ;(this.dust.points.material as THREE.ShaderMaterial).uniforms.uScale.value = (h * this.quality) / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)))
    this.camera.position.set(0, view.centreY, this.distance)
    this.camera.lookAt(0, view.centreY, -4)
    this.camera.updateMatrixWorld()
    this.emit()
  }

  /** A turned phone needs a different sign, so the caller starts again when this changes. */
  static isTall = (canvas: HTMLCanvasElement) => canvas.clientWidth / Math.max(1, canvas.clientHeight) < 0.9
  get tall() {
    return this.layout.tall
  }

  private posters(): PosterLink[] {
    if (this.stage !== 'cases' && !(this.stage === 'wall' && !this.wallHits)) return []
    const still = new THREE.PerspectiveCamera(FOV, this.camera.aspect, 0.5, 120)
    still.position.set(0, this.layout.view.centreY, this.distance)
    still.updateMatrixWorld()
    const { clientWidth: w, clientHeight: h } = this.canvas
    const px = (x: number, y: number) => {
      const p = new THREE.Vector3(x, y, 0.4).project(still)
      return { x: ((p.x + 1) / 2) * w, y: ((1 - p.y) / 2) * h }
    }
    return this.cases.flatMap(({ box, smashed }, index) => {
      if (!smashed) return []
      const a = px(box.x - box.width / 2, box.y + box.height / 2)
      const b = px(box.x + box.width / 2, box.y - box.height / 2)
      return [{ index, left: a.x, top: a.y, width: b.x - a.x, height: b.y - a.y }]
    })
  }

  private emit() {
    if (!this.gone) this.onChange({ stage: this.stage, damage: { ...this.damage, letters: [...this.damage.letters] }, posters: this.posters(), aiming: Boolean(this.pull) })
  }

  play() {
    if (this.running || this.gone) return
    this.running = true
    this.last = performance.now()
    const tick = (now: number) => {
      if (!this.running) return
      this.frame = requestAnimationFrame(tick)
      const real = (now - this.last) / 1000
      this.last = now
      this.watchSpeed(real)
      this.advance(Math.min(real, 1 / 20))
    }
    this.frame = requestAnimationFrame(tick)
  }

  pause() {
    this.running = false
    cancelAnimationFrame(this.frame)
  }

  /** Draws less, a step at a time, on phones that can't keep up. The slower it is, the sooner it steps down. */
  private watchSpeed(real: number) {
    // A gap this long is a tab coming back, not a slow phone.
    if (real > 1.5) return
    this.slowFrames = real > 1 / 40 ? this.slowFrames + real * 40 : Math.max(0, this.slowFrames - 0.5)
    if (this.slowFrames < 40) return
    this.slowFrames = 0
    if (this.quality > 0.5) {
      this.quality = Math.max(0.5, this.quality * 0.75)
      this.resize()
    } else if (this.bloom.enabled) {
      this.bloom.enabled = false
    } else if (real > 0.25 && !this.started) {
      this.pause()
      this.tooSlow()
    }
  }

  dispose() {
    this.gone = true
    this.pause()
    this.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh || o instanceof THREE.Points)) return
      o.geometry.dispose()
      for (const m of [o.material].flat() as THREE.Material[]) {
        for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose()
        m.dispose()
      }
    })
    this.scene.environment?.dispose()
    this.composer.dispose()
    this.renderer.dispose()
    this.world.free()
  }
}
