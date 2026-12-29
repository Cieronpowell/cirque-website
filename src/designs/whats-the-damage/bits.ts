import * as THREE from 'three'

import { puffTexture } from './textures'

/** Dust and sparks: one cloud of points, the oldest reused first. */
export class Dust {
  readonly points: THREE.Points
  private next = 0
  private life: Float32Array
  private span: Float32Array
  private speed: Float32Array
  private weight: Float32Array

  constructor(private count = 420) {
    const g = new THREE.BufferGeometry()
    for (const [name, size] of [['position', 3], ['aTint', 4], ['aSize', 1]] as const) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(count * size), size))
    this.life = new Float32Array(count)
    this.span = new Float32Array(count).fill(1)
    this.speed = new Float32Array(count * 3)
    this.weight = new Float32Array(count)
    this.points = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: { uMap: { value: puffTexture() }, uScale: { value: 600 } },
        vertexShader:
          'attribute vec4 aTint; attribute float aSize; uniform float uScale; varying vec4 vTint; void main(){ vTint=aTint; vec4 m=modelViewMatrix*vec4(position,1.); gl_PointSize=min(480.,aSize*uScale/-m.z); gl_Position=projectionMatrix*m; }',
        fragmentShader: 'uniform sampler2D uMap; varying vec4 vTint; void main(){ gl_FragColor=vec4(vTint.rgb*texture2D(uMap,gl_PointCoord).a*vTint.a,1.); }',
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    )
    this.points.frustumCulled = false
    this.points.renderOrder = 20
  }

  private add(at: THREE.Vector3Like, speed: number[], size: number, span: number, weight: number, tint: number[]) {
    const i = this.next
    this.next = (i + 1) % this.count
    const { position, aTint, aSize } = this.points.geometry.attributes as Record<string, THREE.BufferAttribute>
    position.setXYZ(i, at.x, at.y, at.z)
    aTint.setXYZW(i, tint[0], tint[1], tint[2], 1)
    aSize.setX(i, size)
    this.speed.set(speed, i * 3)
    this.life[i] = this.span[i] = span
    this.weight[i] = weight
  }

  puff(at: THREE.Vector3Like, amount: number, spread: number) {
    for (let i = 0; i < amount; i++) {
      const a = Math.random() * Math.PI * 2
      const push = Math.random() * spread
      this.add({ x: at.x + Math.cos(a) * push * 0.4, y: at.y + Math.sin(a) * push * 0.4, z: 0.4 + Math.random() }, [Math.cos(a) * push, Math.sin(a) * push + 0.4, 1 + Math.random() * 2.5], 1.6 + Math.random() * 2.6, 1.2 + Math.random() * 2, 0, [0.03, 0.01, 0.008])
    }
  }

  spark(at: THREE.Vector3Like, amount: number, force = 9) {
    for (let i = 0; i < amount; i++) {
      const a = Math.random() * Math.PI * 2
      const push = force * (0.25 + Math.random())
      this.add(at, [Math.cos(a) * push, Math.sin(a) * push + 2, 2 + Math.random() * force], 0.06 + Math.random() * 0.1, 0.25 + Math.random() * 0.6, 1, [5, 2.1, 0.6])
    }
  }

  update(dt: number) {
    const { position, aTint } = this.points.geometry.attributes as Record<string, THREE.BufferAttribute>
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] <= 0) continue
      this.life[i] -= dt
      const slow = Math.exp(-(this.weight[i] ? 0.6 : 1.7) * dt)
      this.speed[i * 3 + 1] -= this.weight[i] * 18 * dt
      for (let k = 0; k < 3; k++) {
        this.speed[i * 3 + k] *= slow
        position.array[i * 3 + k] += this.speed[i * 3 + k] * dt
      }
      const left = Math.max(0, this.life[i] / this.span[i])
      aTint.setW(i, this.weight[i] ? left : left * Math.min(1, (1 - left) * 8))
    }
    for (const a of Object.values(this.points.geometry.attributes)) (a as THREE.BufferAttribute).needsUpdate = true
  }
}

/** Glitter-sized splinters that fly and fall but don't collide, so there can be hundreds. */
export class Splinters {
  readonly mesh: THREE.InstancedMesh
  private next = 0
  private at: THREE.Vector3[]
  private speed: THREE.Vector3[]
  private turn: THREE.Euler[]
  private size: Float32Array
  private helper = new THREE.Object3D()

  constructor(material: THREE.Material, private count = 340) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.4, 0, 0.6, -0.2, 0, -0.1, 0.7, 0], 3))
    g.computeVertexNormals()
    this.mesh = new THREE.InstancedMesh(g, material, count)
    this.mesh.frustumCulled = false
    this.at = Array.from({ length: count }, () => new THREE.Vector3(0, -50, 0))
    this.speed = this.at.map(() => new THREE.Vector3())
    this.turn = this.at.map(() => new THREE.Euler())
    this.size = new Float32Array(count)
    this.update(0)
  }

  burst(at: THREE.Vector3Like, amount: number, force: number, spread = 0.4) {
    for (let k = 0; k < amount; k++) {
      const i = this.next
      this.next = (i + 1) % this.count
      const a = Math.random() * Math.PI * 2
      const push = Math.random() ** 0.6 * force
      this.at[i].set(at.x + Math.cos(a) * Math.random() * spread, at.y + Math.sin(a) * Math.random() * spread, 0.9 + Math.random() * 0.5)
      this.speed[i].set(Math.cos(a) * push, Math.sin(a) * push + 2, 2 + Math.random() * force * 1.1)
      this.turn[i].set(Math.random() * 6, Math.random() * 6, 0)
      this.size[i] = 0.06 + Math.random() ** 2 * 0.24
    }
  }

  update(dt: number) {
    for (let i = 0; i < this.count; i++) {
      if (this.at[i].y > -20 && this.speed[i].lengthSq() > 0) {
        this.speed[i].y -= 20 * dt
        this.at[i].addScaledVector(this.speed[i], dt)
        this.turn[i].x += dt * 9
        this.turn[i].y += dt * 7
        if (this.at[i].y < 0.04) {
          this.at[i].y = 0.04
          this.speed[i].set(0, 0, 0)
          this.turn[i].set(-Math.PI / 2 + Math.random() * 0.3, Math.random() * 0.3, Math.random() * 6)
        }
      }
      this.helper.position.copy(this.at[i])
      this.helper.rotation.copy(this.turn[i])
      this.helper.scale.setScalar(this.size[i])
      this.helper.updateMatrix()
      this.mesh.setMatrixAt(i, this.helper.matrix)
    }
    this.mesh.instanceMatrix.needsUpdate = true
  }
}
