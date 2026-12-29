import * as THREE from 'three'

import { smooth, track, trackVec } from '../timeline'
import { lin, NOISE, PASS_UV } from './glsl'
import { lettersMaterial, letterTexture } from './letters'
import { drawPerson } from './people'
import { GRID, groundAt, PLACES, SIZE, TALLER, wayDown, type Terrain } from './terrain'

type RGB = [number, number, number]
type Look = { zenith: RGB; upper: RGB; horizon: RGB; glow: RGB; light: RGB; shade: RGB; haze: RGB }

/** The sky and the light at each point of the night. */
const LOOKS: [number, Look][] = [
  [0, { zenith: lin('#1b1020'), upper: lin('#5c1a24'), horizon: lin('#f0703a', 1.15), glow: lin('#ffb066', 1.4), light: lin('#ff9a5c', 3.6), shade: lin('#3d2a48', 0.85), haze: lin('#6e2a34', 0.85) }],
  [0.35, { zenith: lin('#120a14'), upper: lin('#46101a'), horizon: lin('#d6362a', 1.05), glow: lin('#ff6a3a', 1.1), light: lin('#ff4a2c', 2.9), shade: lin('#2f1a28', 0.9), haze: lin('#5c171c') }],
  [0.62, { zenith: lin('#0b0709'), upper: lin('#240a10'), horizon: lin('#7d1a1d'), glow: lin('#9c2620', 0.5), light: lin('#c0282a', 0.5), shade: lin('#1d1119', 0.9), haze: lin('#2d0c10') }],
  [0.95, { zenith: lin('#070506'), upper: lin('#0f0809'), horizon: lin('#2c0c0e'), glow: lin('#2c0c0e', 0), light: lin('#6b5560', 0.35), shade: lin('#140e13', 0.8), haze: lin('#160809') }],
  [4.55, { zenith: lin('#070608'), upper: lin('#100a10'), horizon: lin('#2a1218'), glow: lin('#2c0c0e', 0), light: lin('#6b5a68', 0.4), shade: lin('#18131b', 0.9), haze: lin('#170d12') }],
  [4.95, { zenith: lin('#151424'), upper: lin('#4a2438'), horizon: lin('#e0583f', 1.0), glow: lin('#ff8a55', 0.9), light: lin('#ff7a55', 0.6), shade: lin('#33283d', 1.0), haze: lin('#6b2e38') }],
  [5.4, { zenith: lin('#3c4468'), upper: lin('#b0707a'), horizon: lin('#ffc08a', 1.25), glow: lin('#ffdca0', 1.9), light: lin('#ffb27a', 3.3), shade: lin('#55548a', 0.9), haze: lin('#a4788e', 0.7) }],
  [6, { zenith: lin('#41639c'), upper: lin('#a9a4b4'), horizon: lin('#ffe2b8', 1.25), glow: lin('#fff0c8', 2.1), light: lin('#ffdcb0', 3.5), shade: lin('#5f74b4', 0.95), haze: lin('#93a0c4', 0.85) }],
]
const lookAt = (t: number, key: keyof Look) => trackVec(t, LOOKS.map(([at, l]) => [at, l[key]] as const))

const SUNSET_AZ = 236
const DAWN_AZ = 128
const towards = (az: number, el: number) => {
  const a = (az * Math.PI) / 180
  const e = (el * Math.PI) / 180
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e))
}

function groundTextures(terrain: Terrain) {
  const { heights, sunset, dawn } = terrain
  const cell = (SIZE * 1000) / (GRID - 1)
  const data = new Uint8Array(GRID * GRID * 4)
  const h = (x: number, z: number) => heights[Math.min(GRID - 1, Math.max(0, z)) * GRID + Math.min(GRID - 1, Math.max(0, x))]
  for (let z = 0; z < GRID; z++)
    for (let x = 0; x < GRID; x++) {
      const i = (z * GRID + x) * 4
      const nx = ((h(x - 1, z) - h(x + 1, z)) / (2 * cell)) * TALLER
      const nz = ((h(x, z - 1) - h(x, z + 1)) / (2 * cell)) * TALLER
      const l = Math.hypot(nx, 1, nz)
      const s = (z >> 1) * (GRID / 2) + (x >> 1)
      data[i] = (nx / l) * 127.5 + 127.5
      data[i + 1] = (nz / l) * 127.5 + 127.5
      data[i + 2] = sunset[s]
      data[i + 3] = dawn[s]
    }
  const tex = new THREE.DataTexture(data, GRID, GRID, THREE.RGBAFormat)
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = 8
  tex.needsUpdate = true
  return tex
}

/** Ski runs cut through the trees, following the real fall line from the top lifts to the valley. */
function runsTexture(paths: [number, number, number][][]) {
  const n = 1024
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = n
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, n, n)
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.strokeStyle = '#fff'
  const to = (v: number) => (v / SIZE + 0.5) * n
  for (const [i, path] of paths.entries()) {
    ctx.lineWidth = 2.2 + (i % 3) * 0.9
    ctx.beginPath()
    path.forEach(([x, , z], k) => (k ? ctx.lineTo(to(x), to(z)) : ctx.moveTo(to(x), to(z))))
    ctx.stroke()
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.flipY = false
  tex.anisotropy = 4
  return tex
}

const lights = (positions: number[], colors: number[], size: number) => {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { on: { value: 0 }, size: { value: size }, time: { value: 0 }, scale: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec3 color; uniform float on,size,time,scale; varying vec3 vC;
      void main(){
        float r=fract(sin(dot(position.xz,vec2(127.1,311.7)))*43758.5);
        vec4 v=modelViewMatrix*vec4(position,1.);
        float lit=smoothstep(r*.8,r*.8+.15,on);
        vC=color*lit*(.85+.15*sin(time*(1.+r*3.)+r*50.));
        gl_Position=projectionMatrix*v;
        float s=size*scale/max(-v.z,.05);
        vC*=min(1.,s/1.6);
        gl_PointSize=clamp(s,1.6,42.);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vC;
      void main(){ float d=length(gl_PointCoord-.5)*2.; float a=exp(-d*d*7.)+.18*smoothstep(1.,0.,d); gl_FragColor=vec4(vC*a,1.); }`,
  })
  const points = new THREE.Points(geometry, material)
  points.frustumCulled = false
  return { points, material, geometry }
}

export type View = { at: THREE.Vector3; look: THREE.Vector3; fov: number; roll?: number }

export function makeMountains(terrain: Terrain, { font, segments, portrait }: { font: string; segments: number; portrait: boolean }) {
  const scene = new THREE.Scene()
  const ground = (x: number, z: number) => groundAt(terrain, x, z)
  const rnd = (() => {
    let s = 7
    return () => (s = (s * 16807) % 2147483647) / 2147483647
  })()

  const sky = {
    zenith: { value: new THREE.Vector3() },
    upper: { value: new THREE.Vector3() },
    horizon: { value: new THREE.Vector3() },
    glow: { value: new THREE.Vector3() },
    sun: { value: new THREE.Vector3(0, 0, -1) },
    stars: { value: 0 },
    time: { value: 0 },
  }
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(50, 48, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: sky,
      vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: /* glsl */ `
        varying vec3 vD; uniform vec3 zenith,upper,horizon,glow,sun; uniform float stars,time; ${NOISE}
        void main(){
          vec3 d=normalize(vD); float y=max(d.y,0.);
          float side=.5+.5*dot(normalize(d.xz),normalize(sun.xz));
          vec3 c=mix(horizon*(.45+.75*side), upper, smoothstep(0.,.2+.1*side,y));
          c=mix(c,zenith,smoothstep(.12,.62,y));
          float s=max(dot(d,sun),0.);
          c+=glow*(pow(s,6.)*.28+pow(s,60.)*.7+smoothstep(.9994,.9998,s)*5.);
          // Long, thin bands of high cloud catching the light from below.
          vec2 q=d.xz/(y+.12);
          float cl=smoothstep(.5,.8,fbm(q*vec2(1.1,2.6)+vec2(time*.004,2.)))*smoothstep(.03,.16,y)*smoothstep(.75,.25,y);
          c+=(horizon*.55*(.3+side)+glow*.12*side)*cl*(1.-stars*.92);
          vec2 g=vec2(atan(d.x,d.z)*90.,d.y*120.); vec2 id=floor(g);
          float r=hash(id); vec2 o=vec2(hash(id+7.),hash(id+13.))*.6+.2;
          float st=smoothstep(.16*r,.0,length(fract(g)-o))*step(.86,r);
          c+=vec3(1.,.87,.75)*st*stars*(.55+.45*sin(time*(1.+r*2.)+r*90.))*smoothstep(.03,.25,y);
          gl_FragColor=vec4(c,1.);
        }`,
    }),
  )
  dome.renderOrder = -2
  scene.add(dome)

  // The land itself.
  const geometry = new THREE.PlaneGeometry(SIZE, SIZE, segments, segments).rotateX(-Math.PI / 2)
  const pos = geometry.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) pos.setY(i, ground(pos.getX(i), pos.getZ(i)))
  geometry.deleteAttribute('normal')
  geometry.deleteAttribute('uv')

  const starts: [number, number][] = []
  for (let i = 0; i < 9; i++) starts.push([PLACES.roundhouse[0] - 0.9 + i * 0.24, PLACES.roundhouse[1] - 0.4 - (i % 3) * 0.25])
  for (let i = 0; i < 9; i++) starts.push([PLACES.rendezvous[0] - 0.5 + i * 0.2, PLACES.rendezvous[1] - 0.9 + (i % 2) * 0.3])
  const runs = starts.map(([x, z]) => wayDown(terrain, x, z, 0.8 * TALLER))

  const [vx, vz] = PLACES.village
  const land = {
    maps: { value: groundTextures(terrain) },
    runs: { value: runsTexture(runs) },
    sun: { value: new THREE.Vector3() },
    sunHeight: { value: 5 },
    dawn: { value: 0 },
    light: { value: new THREE.Vector3() },
    shade: { value: new THREE.Vector3() },
    haze: { value: new THREE.Vector3() },
    glow: sky.glow,
    horizon: sky.horizon,
    thick: { value: 0.05 },
    town: { value: 0 },
    sign: { value: 0 },
    signAt: { value: new THREE.Vector3() },
    village: { value: new THREE.Vector2(vx, vz) },
  }
  const mountain = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: land,
      vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: /* glsl */ `
        varying vec3 vP; uniform sampler2D maps,runs; uniform vec3 sun,light,shade,haze,glow,horizon,signAt; uniform vec2 village;
        uniform float sunHeight,dawn,thick,town,sign; ${NOISE}
        void main(){
          vec2 uv=vP.xz/${SIZE.toFixed(1)}+.5;
          vec4 m=texture2D(maps,uv);
          vec3 n; n.xz=m.xy*2.-1.; n.y=sqrt(max(.02,1.-dot(n.xz,n.xz)));
          float dist=length(vP-cameraPosition);
          float near=smoothstep(14.,2.,dist);
          // Fine relief the survey is too coarse to hold.
          vec2 q=vP.xz*9.; float e=.35;
          float a0=fbm(q), ax=fbm(q+vec2(e,0.)), az=fbm(q+vec2(0.,e));
          n=normalize(n+vec3(a0-ax,0.,a0-az)*(.55+.9*near));
          float km=vP.y/${TALLER.toFixed(2)};
          float steep=1.-n.y;
          float rock=smoothstep(.36,.6,steep+.22*(a0-.45));
          float line=1.62+.28*(noise(vP.xz*3.)-.5);
          float trees=smoothstep(line+.1,line-.18,km)*smoothstep(.35,.62,noise(vP.xz*38.)*.5+noise(vP.xz*90.)*.35+.42*smoothstep(1.75,1.1,km)+.12);
          float run=texture2D(runs,uv).r;
          trees*=1.-run*.95;
          float flat_=smoothstep(.7,.64,km);
          vec3 snow=vec3(.86,.84,.86), rockC=vec3(.12,.085,.085), treeC=vec3(.05,.036,.04);
          vec3 alb=mix(snow,rockC,rock*.88); alb=mix(alb,treeC,trees*.93); alb=mix(alb,vec3(.4,.37,.38),flat_*.4);
          float ridge=mix(m.b,m.a,dawn)*255./6.;
          float open=smoothstep(-.9,1.3,sunHeight-ridge);
          float d=max(dot(n,sun),0.);
          float wrap=max(dot(n,normalize(sun+vec3(0.,.35,0.))),0.);
          vec3 c=alb*light*mix(d,wrap,.35)*open;
          c+=alb*shade*(.35+.65*n.y)*(.75+.25*dot(n,normalize(vec3(sun.x,.6,sun.z))));
          // The red sign and the town throw their own light on the snow.
          vec3 toSign=signAt-vP; float ds=length(toSign);
          c+=alb*vec3(1.5,.42,.13)*sign*max(dot(n,toSign/ds)+.35,0.)*1.9/(1.+ds*ds*.28);
          float dv=distance(vP.xz,village);
          c+=alb*vec3(1.,.42,.16)*town*(.75*exp(-dv*dv*1.6)+.045*exp(-dv*dv*.22))*(1.-.45*trees);
          vec3 v=(vP-cameraPosition)/dist;
          // Conifers up close: each crown catches the light on one side.
          float crowns=smoothstep(7.,2.5,dist)*trees;
          vec2 tq=vP.xz*70.; vec2 td=normalize(sun.xz+1e-4)*.45;
          float crown=noise(tq)*.6+noise(tq*2.1)*.4, lee=noise(tq+td)*.6+noise((tq+td)*2.1)*.4;
          c*=1.+crowns*(clamp((crown-lee)*3.2,-.6,1.1)+(crown-.5)*.8);
          float side=pow(max(dot(normalize(v.xz),normalize(sun.xz)),0.),3.);
          vec3 air=haze+(horizon*.35+glow*.18)*side;
          float low=exp(-max(vP.y-.9,0.)*1.1);
          float f=1.-exp(-dist*thick*(.55+1.5*low));
          c=mix(c,air,clamp(f,0.,.97));
          gl_FragColor=vec4(c,1.);
        }`,
    }),
  )
  scene.add(mountain)

  // The name, standing behind the ridge.
  const aspect = portrait ? 1.02 : 2.55
  const lines = portrait ? [{ text: 'THE', size: 0.25 }, { text: 'CIRQUE', size: 1 }] : [{ text: 'THE', size: 0.27 }, { text: 'CIRQUE', size: 1 }]
  const texW = portrait ? 1024 : 2048
  const sign = lettersMaterial(letterTexture(lines, texW, Math.round(texW / aspect), font), portrait ? 84 : 150, aspect)
  sign.depthWrite = false
  const letters = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sign)
  letters.renderOrder = 1
  scene.add(letters)

  // Town lights: thick around the village, thinning along the highway to Creekside.
  const p: number[] = []
  const c: number[] = []
  const lamp = (x: number, z: number, lift = 0.012) => {
    const warm = rnd()
    p.push(x, ground(x, z) + lift, z)
    const g = 0.5 + rnd() * 1.6
    c.push(...(warm < 0.8 ? [1.6 * g, 0.72 * g, 0.24 * g] : warm < 0.92 ? [1.5 * g, 0.16 * g, 0.12 * g] : [1.1 * g, 1.0 * g, 0.9 * g]))
  }
  const gauss = () => (rnd() + rnd() + rnd() - 1.5) / 1.5
  for (let i = 0; i < 900; i++) {
    const x = vx + gauss() * 1.0
    const z = vz + gauss() * 0.95
    if (ground(x, z) < 0.79 * TALLER) lamp(x, z)
  }
  const [kx, kz] = PLACES.creekside
  for (let i = 0; i < 420; i++) {
    const k = rnd() * 1.25
    const x = vx + (kx - vx) * k + gauss() * 0.45
    const z = vz + (kz - vz) * k + gauss() * 0.45
    if (ground(x, z) < 0.74 * TALLER) lamp(x, z)
  }
  const town = lights(p, c, 26)
  scene.add(town.points)

  // Groomers crawling up and down the runs all night, two lamps and a red tail each.
  const groomers = lights(new Array(runs.length * 3).fill(0), runs.flatMap(() => [3.4, 2.6, 1.6]), 44)
  scene.add(groomers.points)
  const crawl = (time: number) => {
    const at = groomers.geometry.attributes.position as THREE.BufferAttribute
    runs.forEach((run, i) => {
      const k = Math.abs(((time * 0.004 * (1 + (i % 4) * 0.3) + i * 0.37) % 2) - 1) * (run.length - 2)
      const j = Math.floor(k)
      const [a, b] = [run[j], run[j + 1]]
      at.setXYZ(i, a[0] + (b[0] - a[0]) * (k - j), a[1] + (b[1] - a[1]) * (k - j) + 0.02, a[2] + (b[2] - a[2]) * (k - j))
    })
    at.needsUpdate = true
  }

  // The first chairs of the morning, passing close by.
  const chairs = makeChairs()
  scene.add(chairs.group)

  const v3 = (n: number[]) => new THREE.Vector3(n[0], n[1], n[2])

  function view(t: number): View {
    const morning = t > 3.5
    if (!morning) {
      return {
        at: v3(trackVec(t, CAMERA.evening[portrait ? 'tall' : 'wide'].at)),
        look: v3(trackVec(t, CAMERA.evening[portrait ? 'tall' : 'wide'].look)),
        fov: portrait ? 46 : 34,
      }
    }
    const set = CAMERA.morning[portrait ? 'tall' : 'wide']
    return { at: v3(trackVec(t, set.at)), look: v3(trackVec(t, set.look)), fov: portrait ? 46 : 36 }
  }

  function update(t: number, time: number, height: number) {
    for (const k of ['zenith', 'upper', 'horizon', 'glow'] as const) sky[k].value.fromArray(lookAt(t, k))
    for (const k of ['light', 'shade', 'haze'] as const) land[k].value.fromArray(lookAt(t, k))
    const morning = t > 3.5
    const el = morning ? track(t, [[4.6, -3], [5.15, 3], [6, 15]]) : track(t, [[0, 10.5], [0.5, 1.5], [0.7, -4]], false)
    land.dawn.value = morning ? 1 : 0
    land.sunHeight.value = el
    // At night a faint moon stands in for the sun, high in the south-east.
    const night = morning ? 1 - smooth(4.55, 4.85, t) : smooth(0.62, 0.9, t)
    const s = towards(morning ? DAWN_AZ : SUNSET_AZ, Math.max(el, 1.5))
    s.lerp(towards(150, 38), night).normalize()
    land.sunHeight.value = el * (1 - night) + 40 * night
    land.sun.value.copy(s)
    sky.sun.value.copy(towards(morning ? DAWN_AZ : SUNSET_AZ, el))
    sky.stars.value = morning ? 1 - smooth(4.6, 4.95, t) : smooth(0.5, 0.85, t)
    sky.time.value = time
    land.thick.value = track(t, [[0, 0.026], [0.6, 0.034], [1, 0.05], [4, 0.09], [4.8, 0.045], [5.3, 0.016], [6, 0.011]])
    const dark = morning ? 1 - smooth(4.9, 5.25, t) : smooth(0.32, 0.8, t)
    town.material.uniforms.on.value = dark
    town.material.uniforms.time.value = groomers.material.uniforms.time.value = time
    town.material.uniforms.scale.value = groomers.material.uniforms.scale.value = height / 1000
    groomers.material.uniforms.on.value = dark * 1.2
    land.town.value = dark
    crawl(time + t * 90)

    const u = sign.uniforms
    u.time.value = time
    u.power.value = morning ? 0 : smooth(0.16, 0.52, t) * 1.15
    const bone = smooth(5.0, 5.5, t)
    const sunset = 1 - smooth(0.1, 0.55, t)
    u.face.value.fromArray(morning ? lin('#5c1216', 0.5 + bone * 1.3) : lin('#c8321f', 0.1 + sunset * 1.0))
    u.faceTop.value.fromArray(morning ? lin('#a8201f', 0.4 + bone * 1.3) : lin('#ffd9a8', 0.1 + sunset * 1.25))
    u.block.value.fromArray(morning ? lin('#2a0a0c', 0.6 + bone * 0.5) : lin('#3a0a0c', 0.3 + sunset * 0.5))
    const place = morning ? LETTERS.morning : LETTERS.evening
    const k = place[portrait ? 'tall' : 'wide']
    letters.position.set(k.x, k.y - (morning ? (1 - smooth(4.95, 5.6, t)) * k.width * 0.5 : 0), k.z)
    letters.scale.set(k.width, k.width / aspect, 1)
    letters.rotation.y = k.turn
    letters.visible = morning ? t > 4.9 : t < 0.98
    land.signAt.value.set(k.x, k.y - 0.4, k.z - 0.6)
    land.sign.value = u.power.value
    chairs.update(t, time)
  }

  /** From the village the sign is a small glow on the ridge. Call after `update`. */
  function fromVillage() {
    letters.scale.multiplyScalar(1.35 / letters.scale.x)
    letters.position.set(-0.75, 2.33 * TALLER + 0.05, 2.2)
  }

  return { scene, update, view, chairs, fromVillage }
}

type Stops = [number, number[]][]
type Framing = { at: Stops; look: Stops }

/** Where the camera flies, in kilometres, for tall (phone) and wide screens. */
export const CAMERA: Record<'evening' | 'morning', Record<'tall' | 'wide', Framing>> = {
  evening: {
    tall: {
      at: [[0, [-3.2, 3.3, -9.6]], [0.45, [-2.7, 3.0, -8.9]], [0.78, [-1.5, 2.1, -7.0]], [1, [-0.85, 1.16, -5.2]]],
      look: [[0, [-0.8, 3.32, 1.8]], [0.45, [-0.8, 3.15, 1.8]], [0.78, [-0.75, 1.25, -3.2]], [1, [-0.65, 0.95, -3.6]]],
    },
    wide: {
      at: [[0, [-3.6, 3.3, -9.8]], [0.45, [-3.0, 3.0, -9.0]], [0.78, [-1.5, 2.1, -7.0]], [1, [-0.85, 1.16, -5.2]]],
      look: [[0, [0.2, 2.7, 1.8]], [0.45, [0.2, 2.6, 1.8]], [0.78, [-0.6, 1.25, -3.2]], [1, [-0.65, 0.95, -3.6]]],
    },
  },
  morning: {
    tall: {
      at: [[4, [-0.95, 1.25, -5.4]], [4.5, [-1.6, 1.75, -6.8]], [5, [-2.5, 2.7, -8.6]], [6, [-2.9, 3.35, -9.3]]],
      look: [[4, [-0.6, 1.3, -2.2]], [4.5, [-0.7, 1.7, -2.0]], [5, [-0.65, 2.9, 1.8]], [6, [-0.55, 3.35, 1.8]]],
    },
    wide: {
      at: [[4, [-0.95, 1.25, -5.4]], [4.5, [-1.6, 1.75, -6.8]], [5, [-2.7, 2.7, -8.8]], [6, [-3.2, 3.3, -9.6]]],
      look: [[4, [-0.6, 1.3, -2.2]], [4.5, [-0.6, 1.7, -2.0]], [5, [0.2, 2.5, 1.8]], [6, [0.4, 2.8, 1.8]]],
    },
  },
}

const LETTERS = {
  evening: {
    tall: { x: -0.2, y: 4.6, z: 4.2, width: 5.0, turn: Math.PI + 0.2 },
    wide: { x: 1.5, y: 4.35, z: 4.2, width: 9.4, turn: Math.PI + 0.3 },
  },
  morning: {
    tall: { x: 0.1, y: 4.6, z: 4.2, width: 5.0, turn: Math.PI + 0.2 },
    wide: { x: 1.7, y: 4.4, z: 4.2, width: 9.4, turn: Math.PI + 0.3 },
  },
}

/** A chairlift drawn as cut-out silhouettes, riding a cable up across the frame. */
function makeChairs() {
  const drawChair = (riders: ('ski' | 'board')[], seed: number) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 512
    const g = canvas.getContext('2d')!
    g.strokeStyle = g.fillStyle = '#fff'
    g.lineCap = g.lineJoin = 'round'
    const line = (w: number, ...pts: number[]) => {
      g.lineWidth = w
      g.beginPath()
      g.moveTo(pts[0], pts[1])
      for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1])
      g.stroke()
    }
    // Grip and hanger, then the frame, seat back and bench.
    line(16, 244, 4, 268, 4)
    line(8, 256, 0, 262, 60, 256, 118)
    line(8, 92, 338, 84, 180, 104, 132, 128, 118, 384, 118, 408, 132, 428, 180, 420, 338)
    line(16, 88, 338, 424, 338)
    line(5, 86, 262, 426, 262)
    line(5, 87, 300, 425, 300)
    riders.forEach((kind, i) => {
      const x = 256 + (i - (riders.length - 1) / 2) * 80
      const k = (seed * 7 + i * 5) % 8
      g.save()
      g.beginPath()
      g.rect(0, 0, 512, 340)
      g.clip()
      const up = k === 3
      drawPerson(g, x, 340 + 154, 322 + (k % 3) * 9, {
        arms: [[[0.05, 0.14], [0.0, 0.25]], up ? [[0.1, -0.05], [0.12, -0.2]] : [[0.05, 0.14], [0.0, 0.25]]],
        hat: 'helmet', bulk: 1.3, lean: ((k % 4) - 1.5) * 0.012, legs: 'none',
      })
      g.restore()
      // Boots hanging, tails down.
      if (kind === 'ski')
        for (const s of [-1, 1]) {
          line(19, x + s * 14, 342, x + s * 15, 384)
          line(21, x + s * 15, 388, x + s * 16, 398)
          line(7, x + s * 14, 392, x + s * 20 + (k % 3) * 2, 462)
        }
      else {
        line(19, x - 13, 342, x - 16, 388)
        line(19, x + 13, 342, x + 18, 376)
        line(15, x - 44, 424, x + 46, 372)
      }
    })
    const tex = new THREE.CanvasTexture(canvas)
    tex.anisotropy = 4
    return tex
  }
  const loads = [drawChair(['ski', 'ski', 'board'], 1), drawChair(['board', 'ski'], 2), drawChair(['ski', 'board', 'ski', 'ski'], 3), drawChair([], 4)]
  const tone = { value: new THREE.Vector3() }
  const opacity = { value: 1 }
  const materials = loads.map((map) => new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { map: { value: map }, tone, opacity },
    vertexShader: PASS_UV,
    fragmentShader: 'varying vec2 vUv; uniform sampler2D map; uniform vec3 tone; uniform float opacity; void main(){ float a=texture2D(map,vUv).a; gl_FragColor=vec4(tone,a*opacity); }',
  }))
  const group = new THREE.Group()
  const count = 7
  const seats = [1, 3, 0, 2, 1, 0, 2].map((load) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), materials[load])
    mesh.renderOrder = 5
    group.add(mesh)
    return mesh
  })
  const cable = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { tone, opacity }, vertexShader: PASS_UV, fragmentShader: 'uniform vec3 tone; uniform float opacity; void main(){ gl_FragColor=vec4(tone,opacity); }' }),
  )
  cable.renderOrder = 5
  group.add(cable)
  /** Lives in camera space: the engine hangs this group on the camera. */
  let halfW = 0.3
  return {
    group,
    fit(aspect: number, fov: number) {
      halfW = Math.tan((fov * Math.PI) / 360) * aspect
    },
    update(t: number, time: number) {
      const show = smooth(5.12, 5.4, t)
      group.visible = show > 0
      if (!group.visible) return
      opacity.value = show
      tone.value.fromArray(lin('#1a0b10', 0.9))
      const size = Math.min(0.2, halfW * 0.62)
      const gap = size * 1.75
      const travel = (time * 0.012 + (t - 5) * 0.5) % gap
      const slope = 0.34
      const y0 = 0.02
      for (const [i, seat] of seats.entries()) {
        const x = (i - (count - 1) / 2) * gap + travel
        // Straight up the hill from bottom left to top right.
        const near = 1 + (0.25 * -x) / (halfW + 0.2)
        seat.scale.setScalar(size * near)
        seat.position.set(x, y0 + x * slope - (size * near) / 2, -1)
        seat.rotation.z = Math.sin(time * 0.7 + i * 2) * 0.02
      }
      cable.position.set(0, y0, -1)
      cable.rotation.z = Math.atan(slope)
      cable.scale.set(6, 0.0022, 1)
    },
  }
}
