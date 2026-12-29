import * as THREE from 'three'

import { clamp, smooth, strollDistance, track } from '../timeline'
import { lin, NOISE, PASS_UV } from './glsl'
import { lettersMaterial, letterTexture } from './letters'
import type { View } from './mountains'
import { drawPerson, makePeople, peopleTexture, STREET_POSES, type Person } from './people'

export type StreetSign = { title: string }

/** Metres from the start of the stroll to each hanging sign, to where the queue starts, and to the door. */
export const signDistance = (i: number) => 11 + i * 9.5
export const streetPlan = (count: number) => {
  const queue = signDistance(Math.max(count, 1) - 1) + 7
  return { queue, door: queue + 19 }
}
const HALF = 4.3

/** A chalet front: stone below, timber above, warm windows, snow on every ledge. */
function facade(seed: number, w = 768, h = 1024) {
  let s = seed * 7919 + 13
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d')!
  const base = ['#1d0f0d', '#221211', '#190e10', '#23140f'][seed % 4]
  g.fillStyle = base
  g.fillRect(0, 0, w, h)
  for (let y = 0; y < h * 0.72; y += 13) {
    g.fillStyle = `rgba(0,0,0,${0.25 + r() * 0.3})`
    g.fillRect(0, y, w, 2)
    g.fillStyle = `rgba(255,170,110,${r() * 0.035})`
    g.fillRect(0, y + 2, w, 11)
  }
  // Stone.
  const ground = h * 0.7
  g.fillStyle = '#150e0f'
  g.fillRect(0, ground, w, h - ground)
  for (let y = ground; y < h; y += 26)
    for (let x = -r() * 40; x < w; ) {
      const bw = 34 + r() * 50
      g.fillStyle = `rgba(${120 + r() * 60},${80 + r() * 40},${70 + r() * 30},${0.08 + r() * 0.1})`
      g.fillRect(x + 1, y + 1, bw - 2, 24)
      x += bw
    }
  const glowing = (x: number, y: number, ww: number, wh: number, power: number) => {
    const hue = r()
    const mid = hue < 0.72 ? [255, 150, 66] : hue < 0.88 ? [255, 70, 40] : [255, 188, 120]
    // Light spilling onto the wall around it.
    const spill = g.createRadialGradient(x + ww / 2, y + wh / 2, 4, x + ww / 2, y + wh / 2, Math.max(ww, wh) * 1.15)
    spill.addColorStop(0, `rgba(${mid},${0.3 * power})`)
    spill.addColorStop(1, `rgba(${mid},0)`)
    g.fillStyle = spill
    g.fillRect(x - ww, y - wh, ww * 3, wh * 3)
    const grad = g.createLinearGradient(0, y, 0, y + wh)
    grad.addColorStop(0, `rgb(${mid.map((v) => v * power)})`)
    grad.addColorStop(1, `rgb(${mid.map((v, i) => v * power * [0.72, 0.5, 0.4][i])})`)
    g.fillStyle = grad
    g.fillRect(x, y, ww, wh)
  }
  const frame = (x: number, y: number, ww: number, wh: number, across: number, down: number) => {
    g.strokeStyle = '#0d0707'
    g.lineWidth = 9
    g.strokeRect(x, y, ww, wh)
    g.lineWidth = 4
    for (let i = 1; i < across; i++) g.strokeRect(x + (ww * i) / across, y, 0.1, wh)
    for (let i = 1; i < down; i++) g.strokeRect(x, y + (wh * i) / down, ww, 0.1)
    g.fillStyle = '#8f7f7c'
    g.beginPath()
    g.ellipse(x + ww / 2, y + wh + 6, ww / 2 + 10, 7, 0, Math.PI, 0)
    g.fill()
  }
  // Two floors of rooms with a balcony each.
  const cols = 3 + (seed % 2)
  for (let floor = 0; floor < 3; floor++) {
    const y = h * (0.12 + floor * 0.19)
    for (let c = 0; c < cols; c++) {
      if (floor === 0 && (c === 0 || c === cols - 1)) continue
      const ww = (w / cols) * 0.46
      const x = (w / cols) * (c + 0.5) - ww / 2
      const on = r() < 0.62
      if (on) glowing(x, y, ww, h * 0.1, 0.55 + r() * 0.45)
      else {
        g.fillStyle = '#0c0809'
        g.fillRect(x, y, ww, h * 0.1)
      }
      if (on && r() < 0.5) {
        // Someone's curtain, or someone at the window.
        g.fillStyle = 'rgba(40,10,6,0.55)'
        g.fillRect(x, y, ww * 0.24, h * 0.1)
        g.fillRect(x + ww * 0.76, y, ww * 0.24, h * 0.1)
      }
      frame(x, y, ww, h * 0.1, 2, 2)
    }
    if (floor > 0) {
      const by = y + h * 0.125
      g.fillStyle = '#0d0808'
      g.fillRect(0, by, w, 10)
      for (let x = 6; x < w; x += 17) g.fillRect(x, by - 38, 5, 38)
      g.fillRect(0, by - 42, w, 7)
      g.fillStyle = '#786766'
      for (let x = 0; x < w; x += 24) {
        g.beginPath()
        g.ellipse(x + 12, by - 42, 15, 5 + r() * 4, 0, Math.PI, 0)
        g.fill()
      }
    }
  }
  // Shopfront.
  const sy = h * 0.735
  const sh = h * 0.215
  const door = r() < 0.5 ? 0.06 : 0.72
  glowing(w * (door < 0.5 ? 0.34 : 0.06), sy, w * 0.6, sh, 0.8)
  for (let i = 0; i < 34; i++) {
    g.fillStyle = `rgba(30,8,4,${0.25 + r() * 0.5})`
    const bx = w * (door < 0.5 ? 0.36 : 0.08) + r() * w * 0.54
    const bh = sh * (0.2 + r() * 0.42)
    g.fillRect(bx, sy + sh - bh, 10 + r() * 34, bh)
  }
  // Shelves, hanging lamps and somebody inside.
  const wx = w * (door < 0.5 ? 0.34 : 0.06)
  g.fillStyle = 'rgba(38,10,5,0.75)'
  for (const f of [0.34, 0.6]) g.fillRect(wx, sy + sh * f, w * 0.6, 5)
  for (let i = 0; i < 3; i++) {
    const px = wx + w * (0.1 + i * 0.2)
    drawPerson(g, px + r() * 30, sy + sh * 1.45, sh * (1.15 + r() * 0.12), STREET_POSES[Math.floor(r() * 7)])
    const lamp = g.createRadialGradient(px, sy + 26, 2, px, sy + 26, 60)
    lamp.addColorStop(0, 'rgba(255,240,200,1)')
    lamp.addColorStop(0.2, 'rgba(255,190,110,0.7)')
    lamp.addColorStop(1, 'rgba(255,150,70,0)')
    g.fillStyle = lamp
    g.fillRect(px - 60, sy, 120, 90)
    g.fillStyle = 'rgba(38,10,5,0.8)'
  }
  frame(wx, sy, w * 0.6, sh, 6, 2)
  glowing(w * door, sy + 6, w * 0.2, h - sy - 6, 0.6)
  g.fillStyle = '#120a0a'
  g.fillRect(w * door + 12, sy + 90, w * 0.2 - 24, h)
  frame(w * door, sy + 6, w * 0.2, h - sy, 1, 1)
  // Heavy timbers.
  g.fillStyle = '#0c0707'
  for (const x of [0, w - 20]) g.fillRect(x, 0, 20, h)
  g.fillRect(0, ground - 16, w, 24)
  g.fillStyle = '#7d6a68'
  g.fillRect(0, ground - 21, w, 6)
  const tex = new THREE.CanvasTexture(canvas)
  tex.anisotropy = 8
  return tex
}

const wallMaterial = (map: THREE.Texture, fog: { value: THREE.Vector3 }) =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { map: { value: map }, fog },
    vertexShader: 'varying vec2 vUv; varying float vD; void main(){ vUv=uv; vec4 v=modelViewMatrix*vec4(position,1.); vD=-v.z; gl_Position=projectionMatrix*v; }',
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying float vD; uniform sampler2D map; uniform vec3 fog;
      void main(){ vec3 c=pow(texture2D(map,vUv).rgb,vec3(2.2)); float l=max(c.r,c.g);
        c=c*.95+c*.75*smoothstep(.3,1.,l); c=mix(c,fog,1.-exp(-vD*.021)); gl_FragColor=vec4(c,1.); }`,
  })

export function makeStreet({ font, signs, backdrop, light, portrait }: { font: string; signs: StreetSign[]; backdrop: THREE.Texture; light: boolean; portrait: boolean }) {
  const scene = new THREE.Scene()
  const plan = streetPlan(signs.length)
  const end = plan.door
  let s = 91
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
  const fog = { value: new THREE.Vector3(...lin('#2c0f10', 0.8)) }

  const sky = new THREE.Mesh(
    new THREE.PlaneGeometry(190, 142),
    new THREE.ShaderMaterial({ depthWrite: false, uniforms: { map: { value: backdrop } }, vertexShader: PASS_UV, fragmentShader: 'varying vec2 vUv; uniform sampler2D map; void main(){ gl_FragColor=vec4(texture2D(map,vUv).rgb*1.5,1.); }' }),
  )
  sky.renderOrder = -3
  scene.add(sky)

  // Chalets down both sides.
  const fronts = Array.from({ length: light ? 4 : 6 }, (_, i) => wallMaterial(facade(i + 1), fog))
  const snowRoof = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { fog },
    vertexShader: 'varying vec3 vN,vP; varying float vD; void main(){ vN=mat3(modelMatrix)*normal; vP=(modelMatrix*vec4(position,1.)).xyz; vec4 v=modelViewMatrix*vec4(position,1.); vD=-v.z; gl_Position=projectionMatrix*v; }',
    fragmentShader: /* glsl */ `
      varying vec3 vN,vP; varying float vD; uniform vec3 fog; ${NOISE}
      void main(){ vec3 n=normalize(vN); float up=n.y;
        vec3 c=mix(vec3(.2,.105,.085),vec3(.085,.062,.08),smoothstep(-.2,.5,up))*(.6+.5*noise(vP.xz*3.+vP.y));
        if(up<-.1) c=vec3(.02,.01,.008);
        c=mix(c,fog,1.-exp(-vD*.021)); gl_FragColor=vec4(c,1.); }`,
  })
  let k = 0
  for (const side of [-1, 1]) {
    let z = 6
    while (z > -end - 4) {
      const w = 8 + rnd() * 4
      const h = 8.5 + rnd() * 3.5
      const rise = 2.6 + rnd() * 1.4
      const back = rnd() * 0.9
      const x = side * (HALF + back)
      const shape = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(w / 2, h), new THREE.Vector2(0, h + rise), new THREE.Vector2(-w / 2, h)])
      const geo = new THREE.ShapeGeometry(shape)
      const p = geo.attributes.position
      const uv = geo.attributes.uv as THREE.BufferAttribute
      for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / (h + rise * 0.5))
      const wall = new THREE.Mesh(geo, fronts[k % fronts.length])
      wall.position.set(x, 0, z - w / 2)
      wall.rotation.y = (-side * Math.PI) / 2
      scene.add(wall)
      // The end wall you see as you walk towards it.
      const cheek = new THREE.Mesh(new THREE.PlaneGeometry(6, h), fronts[(k + 2) % fronts.length])
      cheek.position.set(x + side * 3, h / 2, z)
      scene.add(cheek)
      const len = Math.hypot(w / 2 + 0.7, rise * ((w / 2 + 0.7) / (w / 2)))
      for (const d of [-1, 1]) {
        const roof = new THREE.Mesh(new THREE.BoxGeometry(len, 0.42, 7), snowRoof)
        roof.position.set(0, h + rise / 2 - (rise * 0.7) / w + 0.1, 2.4)
        roof.position.x = (d * (w / 2 + 0.7)) / 2
        roof.rotation.z = -d * Math.atan2(rise, w / 2)
        const g = new THREE.Group()
        g.add(roof)
        g.position.copy(wall.position)
        g.rotation.y = (-side * Math.PI) / 2
        roof.position.z = -2.4
        scene.add(g)
      }
      z -= w + 0.25
      k++
    }
  }

  const red = { value: 0 }
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(30, end + 40).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: { fog, door: { value: -end }, red },
      vertexShader: 'varying vec3 vP; varying float vD; void main(){ vP=(modelMatrix*vec4(position,1.)).xyz; vec4 v=viewMatrix*vec4(vP,1.); vD=-v.z; gl_Position=projectionMatrix*v; }',
      fragmentShader: /* glsl */ `
        varying vec3 vP; varying float vD; uniform vec3 fog; uniform float door,red; ${NOISE}
        void main(){
          float n=fbm(vP.xz*1.7), tread=fbm(vP.xz*vec2(7.,5.));
          float path=smoothstep(3.2,.6,abs(vP.x+sin(vP.z*.2)*.4));
          vec3 snow=vec3(.62,.6,.68)*(.6+.55*n)-path*.26*smoothstep(.35,.7,tread);
          // Windows each side pour warm light across the snow.
          float pool=.35+.65*pow(.5+.5*sin(vP.z*.9+sign(vP.x)*1.3),2.);
          vec3 c=snow*vec3(1.,.42,.15)*(.10+.62*pool*smoothstep(.6,4.3,abs(vP.x)));
          c+=snow*vec3(.17,.1,.1);
          // Wet, trodden ice shines back towards you.
          vec3 v=normalize(cameraPosition-vP); float graze=pow(1.-v.y,5.);
          c+=vec3(1.,.42,.16)*graze*path*(.1+.6*smoothstep(.42,.6,tread))*.5;
          float dd=distance(vP.xz,vec2(0.,door+.5));
          c+=(snow*1.3+graze*path*.5)*vec3(1.7,.13,.07)*red*2.2/(1.+dd*dd*.07);
          c=mix(c,fog,1.-exp(-vD*.024));
          gl_FragColor=vec4(c,1.);
        }`,
    }),
  )
  floor.position.z = -end / 2
  scene.add(floor)

  // Strings of bulbs from eave to eave.
  const bulbs: number[] = []
  const wires: number[] = []
  for (let z = -1.5; z > -end + 5; z -= 4.6) {
    const y0 = 5.1 + rnd() * 0.5
    const y1 = 5.1 + rnd() * 0.5
    const twist = (rnd() - 0.5) * 3
    let prev: number[] | null = null
    for (let i = 0; i <= 22; i++) {
      const f = i / 22
      const pt = [(f * 2 - 1) * (HALF + 0.3), y0 + (y1 - y0) * f - Math.sin(f * Math.PI) * 0.95, z + twist * (f - 0.5)]
      if (prev) wires.push(...prev, ...pt)
      if (i && i < 22) bulbs.push(pt[0], pt[1] - 0.09, pt[2])
      prev = pt
    }
  }
  const wire = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)), new THREE.LineBasicMaterial({ color: 0x0b0606 }))
  scene.add(wire)
  const bulbMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { time: { value: 0 }, px: { value: 900 } },
    vertexShader: 'uniform float time,px; varying float vL; void main(){ vec4 v=modelViewMatrix*vec4(position,1.); float r=fract(sin(dot(position,vec3(12.9,78.2,37.7)))*43758.5); vL=(.8+.2*sin(time*(1.+r*2.)+r*60.))*exp(v.z*.016); gl_Position=projectionMatrix*v; gl_PointSize=clamp(.34*px/max(-v.z,.4),2.,70.); }',
    fragmentShader: 'varying float vL; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=smoothstep(.3,.16,d)*3.2+exp(-d*d*6.)*.3*smoothstep(1.,.6,d); gl_FragColor=vec4(vec3(1.,.56,.22)*a*vL,1.); }',
  })
  const bulbPoints = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(bulbs, 3)), bulbMat)
  bulbPoints.frustumCulled = false
  scene.add(bulbPoints)

  // The end of the street: a black wall, a red doorway, and the name in bulbs.
  const front = new THREE.Group()
  front.position.z = -end
  scene.add(front)
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 13),
    new THREE.ShaderMaterial({
      uniforms: { red, time: { value: 0 }, near: { value: 0 }, fog },
      vertexShader: 'varying vec3 vP; varying float vD; void main(){ vP=position+vec3(0.,6.5,0.); vec4 v=modelViewMatrix*vec4(position,1.); vD=-v.z; gl_Position=projectionMatrix*v; }',
      fragmentShader: /* glsl */ `
        varying vec3 vP; varying float vD; uniform float red,time,near; uniform vec3 fog; ${NOISE}
        void main(){
          vec2 p=vP.xy; float brick=smoothstep(.0,.06,min(fract(p.y*7.),.6*fract(p.x*2.6+.5*floor(p.y*7.))))*.35+.65;
          vec3 c=vec3(.03,.017,.017)*brick*(.6+.8*noise(p*2.));
          float sg=distance(p,vec2(0.,5.1)); c+=vec3(.2,.065,.022)*brick*red*exp(-sg*sg*.12);
          vec2 q=abs(p-vec2(0.,1.45))-vec2(1.15,1.45); float d=length(max(q,0.))+min(max(q.x,q.y),0.);
          c+=vec3(.8,.035,.02)*red*brick*exp(-max(d,0.)*1.9)*.3;
          // Inside: smoke, and a light that turns.
          float sm=fbm(p*vec2(1.6,1.1)+vec2(time*.1,-time*.25));
          float turn=.65+.35*sin(time*1.9+p.x*1.2);
          vec2 o=p-vec2(0.,1.75); float an=atan(o.y,o.x);
          float rays=pow(.5+.5*sin(an*9.+time*.5),3.)+.6*pow(.5+.5*sin(an*5.-time*.33),4.);
          vec3 inside=vec3(.75,.022,.016)*(.25+1.2*sm)*turn+vec3(1.5,.13,.07)*rays*sm*smoothstep(1.9,.2,length(o))+vec3(2.6,.9,.45)*exp(-dot(o,o)*9.)*(1.-near*.85);
          inside*=1.-near*.55;
          inside*=smoothstep(-.1,1.1,p.y);
          c=mix(inside*(.25+red),c,smoothstep(-.01,.01,d));
          c=mix(vec3(.008),c,smoothstep(.0,.03,abs(d-.06)-.05));
          c=mix(c,fog*.6,1.-exp(-vD*.016));
          gl_FragColor=vec4(c,1.);
        }`,
    }),
  )
  face.position.y = 6.5
  front.add(face)
  const signAspect = portrait ? 1.5 : 2.7
  const signW = portrait ? 4.4 : 7
  const sign = lettersMaterial(letterTexture([{ text: 'THE', size: 0.3 }, { text: 'CIRQUE', size: 1 }], 1024, Math.round(1024 / signAspect), font), portrait ? 74 : 110, signAspect)
  const letters = new THREE.Mesh(new THREE.PlaneGeometry(signW, signW / signAspect), sign)
  letters.position.set(0, 3.65 + signW / signAspect / 2, 0.35)
  sign.uniforms.face.value.fromArray(lin('#7a1a1a', 0.5))
  sign.uniforms.faceTop.value.fromArray(lin('#a8201f', 0.6))
  sign.uniforms.block.value.fromArray(lin('#1a0708'))
  front.add(letters)

  // The queue down the right, a couple of people wandering, one on the door.
  const people: Person[] = []
  for (let i = 0; i < 19; i++) people.push({ x: 1.75 + (i % 2) * 0.55 + rnd() * 0.25, y: 0, z: -end + 2.2 + i * 0.82 + rnd() * 0.3, height: 1.62 + rnd() * 0.24, pose: Math.floor(rnd() * 7), flip: rnd() < 0.5, beat: rnd() * 9 })
  people.push({ x: -1.75, y: 0, z: -end + 1.4, height: 1.95, pose: 7, beat: 3 })
  for (const [x, h, pose] of [[-0.78, 1.7, 1], [0.86, 1.78, 0], [0.42, 1.62, 4]]) people.push({ x, y: 0, z: -end + 0.25, height: h, pose, beat: x * 5 })
  for (let i = 0; i < 12; i++) people.push({ x: (rnd() < 0.5 ? -1 : 1) * (2.1 + rnd() * 1.3), y: 0, z: -9 - i * ((plan.queue - 6) / 12) - rnd() * 2, height: 1.6 + rnd() * 0.28, pose: Math.floor(rnd() * 7), flip: rnd() < 0.5, beat: rnd() * 9 })
  const crowd = makePeople(people, peopleTexture(STREET_POSES))
  crowd.material.uniforms.fog.value = fog.value
  crowd.material.uniforms.bounce.value = 0.12
  crowd.mesh.renderOrder = 2
  scene.add(crowd.mesh)

  const distances = signs.map((_, i) => signDistance(i))
  /** Metres along the street at `t`. */
  const walked = (t: number) => (t < 2 ? strollDistance(clamp(t - 1), distances, plan.queue - 3.5) : track(t, [[2, plan.queue - 3.5], [2.62, end - 7.5], [2.84, end - 3.2], [3, end + 0.2]]))
  /** Side to side: step around each sign once it has been read. */
  const drift = (m: number) =>
    distances.reduce((x, d, i) => x + (i % 2 ? 1 : -1) * 0.85 * smooth(d - 4.2, d - 1.6, m) * (1 - smooth(d, d + 3.4, m)), 0)

  return {
    scene,
    signPosition: (i: number) => ({ x: (i % 2 ? -1 : 1) * (portrait ? 0.12 : 0.75), y: 2.12, z: -distances[i], turn: (i % 2 ? 1 : -1) * 0.13 }),
    walked,
    view(t: number, time: number): View {
      const m = walked(t)
      const x = drift(m)
      const bob = Math.sin(m * 3.6) * 0.022
      const near = smooth(end - 16, end - 8, m)
      const lookY = 2.35 + near * (portrait ? 0.1 : 0.25) * (1 - smooth(end - 6, end - 1, m)) - smooth(end - 6, end - 1, m) * 0.6
      return {
        at: new THREE.Vector3(x + Math.sin(time * 0.4) * 0.03, 1.72 + bob, -m),
        look: new THREE.Vector3(x * 0.35, lookY, -m - 9),
        fov: portrait ? 60 : 48,
        roll: Math.sin(m * 1.8) * 0.004,
      }
    },
    update(t: number, time: number, px: number) {
      const m = walked(t)
      sky.position.set(0, portrait ? 44 : 27, -m - 150)
      bulbMat.uniforms.time.value = time
      bulbMat.uniforms.px.value = px
      red.value = 0.35 + 0.65 * smooth(plan.queue - 12, plan.queue + 4, m)
      ;(face.material as THREE.ShaderMaterial).uniforms.time.value = time
      // Your eyes get used to it as you walk in.
      ;(face.material as THREE.ShaderMaterial).uniforms.near.value = smooth(end - 6, end - 1.2, m)
      sign.uniforms.time.value = time
      sign.uniforms.power.value = smooth(1.6, 2.25, t) * 1.15
      crowd.material.uniforms.time.value = time * 0.25
      const k = red.value
      crowd.material.uniforms.rim.value.set(1.1, 0.42 - 0.25 * k, 0.17 - 0.09 * k)
    },
  }
}
