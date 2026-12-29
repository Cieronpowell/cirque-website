import * as THREE from 'three'

import { clamp, PEAK, smooth, track } from '../timeline'
import { NOISE, PASS_UV } from './glsl'
import type { View } from './mountains'
import { drawPerson, FLOOR_POSES, makePeople, peopleTexture, type Person } from './people'

export type Act = { name: string; photo?: string | null }

/** Red first, then cold white, then amber: each DJ gets their own light. */
export const MOODS: [number, number, number][] = [
  [1, 0.07, 0.045],
  [0.95, 0.86, 0.78],
  [1, 0.36, 0.06],
]

/** The peak chapter is split evenly between the acts, after a moment to walk in. */
export function actAt(t: number, count: number) {
  const p = clamp((t - 3 - PEAK.from) / PEAK.length, 0, 0.9999) * Math.max(count, 1)
  return { index: Math.floor(p), part: p % 1 }
}

/** A name set as big as the wall allows, one word a line. */
function nameTexture(name: string, font: string, aspect: number) {
  const w = aspect >= 1 ? 1024 : 768
  const h = Math.round(w / aspect)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d')!
  g.fillStyle = '#000'
  g.fillRect(0, 0, w, h)
  g.fillStyle = '#fff'
  const words = name.toUpperCase().split(/\s+/).slice(0, 3)
  const rows = words.length === 1 && aspect < 1 ? 1 : words.length
  const usable = h * (rows === 1 ? (aspect < 1 ? 0.5 : 0.72) : 0.84)
  const row = usable / rows
  words.forEach((word, i) => {
    g.font = `400 300px ${font}`
    const m = g.measureText(word)
    const inkH = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent
    const sx = Math.min((w * 0.9) / m.width, ((row * 0.9) / inkH) * 1.9)
    const sy = (row * 0.88) / inkH
    g.setTransform(sx, 0, 0, sy, w / 2 - (m.width * sx) / 2, (h - usable) / 2 + row * i + row * 0.06 + m.actualBoundingBoxAscent * sy)
    g.fillText(word, 0, 0)
  })
  g.setTransform(1, 0, 0, 1, 0, 0)
  return new THREE.CanvasTexture(canvas)
}

export function makeClub({ font, acts, light, portrait }: { font: string; acts: Act[]; light: boolean; portrait: boolean }) {
  const scene = new THREE.Scene()
  let s = 37
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
  const wallW = portrait ? 6.6 : 15
  const wallH = portrait ? 8.4 : 7
  const wallZ = -15
  const mood = { value: new THREE.Vector3(...MOODS[0]) }
  const time = { value: 0 }
  const energy = { value: 0 }

  const room = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 40),
    new THREE.ShaderMaterial({
      uniforms: { mood, time, energy },
      vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: /* glsl */ `
        varying vec3 vP; uniform vec3 mood; uniform float time,energy; ${NOISE}
        void main(){ vec2 p=vP.xy; float sm=fbm(p*.22+vec2(time*.05,-time*.03));
          float g=exp(-dot(p*vec2(.06,.11),p*vec2(.06,.11)));
          gl_FragColor=vec4(mood*mix(1.,.24,smoothstep(.5,.8,mood.b))*(.012+.17*g*sm)*(.5+energy)+vec3(.004,.002,.002),1.); }`,
    }),
  )
  room.position.set(0, 5, wallZ - 1)
  scene.add(room)

  // The LED wall.
  const names = acts.map((a) => nameTexture(a.name, font, wallW / wallH))
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)
  blank.needsUpdate = true
  const photos: (THREE.Texture | null)[] = acts.map(() => null)
  acts.forEach((a, i) => {
    if (!a.photo) return
    new THREE.TextureLoader().load(a.photo, (tex) => {
      tex.minFilter = THREE.LinearFilter
      tex.generateMipmaps = false
      photos[i] = tex
    })
  })
  const wall = {
    name: { value: (names[0] ?? blank) as THREE.Texture },
    photo: { value: blank as THREE.Texture },
    photoAspect: { value: 1 },
    hasPhoto: { value: 0 },
    part: { value: 0 },
    seed: { value: 0 },
    cells: { value: new THREE.Vector2(portrait ? 104 : 210, Math.round(((portrait ? 104 : 210) * wallH) / wallW)) },
    wallAspect: { value: wallW / wallH },
    mood,
    time,
    energy,
  }
  const led = new THREE.Mesh(
    new THREE.PlaneGeometry(wallW, wallH),
    new THREE.ShaderMaterial({
      uniforms: wall,
      vertexShader: PASS_UV,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; uniform sampler2D name,photo; uniform vec2 cells; uniform float photoAspect,hasPhoto,part,seed,wallAspect,time,energy; uniform vec3 mood; ${NOISE}
        void main(){
          vec2 id=floor(vUv*cells), uv=(id+.5)/cells, f=fract(vUv*cells)-.5;
          float beat=pow(1.-fract(time*2.133),2.);
          // The picture tears in slices as one act takes over from the last.
          float tear=smoothstep(.13,0.,part)+smoothstep(.93,1.,part);
          float slice=floor(uv.y*22.);
          uv.x+=(hash(vec2(slice,floor(time*9.)))-.5)*tear*.9;
          // Behind the name: diamonds, pulled towards a point like a tent roof.
          vec2 c=(uv-vec2(.5,.42))*vec2(wallAspect,1.);
          float r=length(c), a=atan(c.y,c.x);
          vec2 k=vec2(a*7./3.14159*2., log(r+.02)*3.2-time*.55);
          vec2 dq=abs(fract(k)-.5); float dia=step(dq.x+dq.y,.5);
          vec3 col=mood*mix(.02,.36,dia)*(.35+.65*smoothstep(.02,.7,r))*(.75+.45*beat);
          if(hasPhoto>.5){
            vec2 p=uv-.5; float k2=wallAspect/photoAspect; if(k2>1.) p.y/=1.; 
            p= k2>1. ? vec2(p.x,p.y/k2) : vec2(p.x*k2,p.y);
            p=p/(1.12-.1*part)+.5;
            vec3 ph=texture2D(photo,p).rgb; float l=dot(ph,vec3(.3,.55,.15)); l=smoothstep(.015,.42,l);
            vec3 duo=mix(mood*.02,mood*1.1+.08,l);
            float show=smoothstep(.06,.16,part)*(1.-smoothstep(.4,.52,part));
            float wipe=step(hash(vec2(slice,seed)),show*1.05);
            col=mix(col,duo,wipe*step(.01,show));
          }
          float grow=mix(1.25,1.,smoothstep(.0,.2,part))+beat*.012;
          vec2 q=(uv-.5)/grow+.5;
          float in_=smoothstep(.36,.5,part);
          float nm=texture2D(name,q).r*step(abs(q.x-.5),.5)*step(abs(q.y-.5),.5);
          float sh=texture2D(name,q+vec2(-.012,.012)).r;
          float on=(hasPhoto>.5?in_:1.);
          col=mix(col,vec3(.004),sh*on*.9);
          vec3 ink=mix(vec3(1.05,.9,.7),vec3(1.5,.05,.03),smoothstep(.55,.6,mood.g));
          col=mix(col,ink*(.85+.35*beat),nm*on);
          float dot_=smoothstep(.5,.28,length(f));
          gl_FragColor=vec4(col*dot_*1.5*(.3+.7*energy)+col*.05,1.);
        }`,
    }),
  )
  led.position.set(0, 1.5 + wallH / 2, wallZ)
  scene.add(led)

  // Booth and DJ, cut out against the wall.
  const booth = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      transparent: true,
      uniforms: { map: { value: boothTexture() }, mood, time },
      vertexShader: PASS_UV,
      fragmentShader: 'varying vec2 vUv; uniform sampler2D map; uniform vec3 mood; void main(){ vec4 m=texture2D(map,vUv); float up=texture2D(map,vUv+vec2(0.,.008)).a; vec3 c=vec3(.006,.003,.003)+mood*clamp(m.a-up,0.,1.)*1.4+mood*m.g*step(m.r,.5)*1.6; gl_FragColor=vec4(c,m.a); }',
    }),
  )
  const boothW = portrait ? 4.6 : 5.6
  booth.scale.set(boothW, boothW * 0.625, 1)
  booth.position.set(0, 1.25 + (boothW * 0.625) / 2, wallZ + 1.6)
  scene.add(booth)

  // Beams: strips that always turn to face you, thick with smoke.
  const N = light ? 12 : 18
  const LASERS = light ? 18 : 28
  const total = N + LASERS
  const geo = new THREE.InstancedBufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3))
  geo.setIndex([0, 1, 2, 0, 2, 3])
  const from = new THREE.InstancedBufferAttribute(new Float32Array(total * 3), 3)
  const dir = new THREE.InstancedBufferAttribute(new Float32Array(total * 3), 3)
  const info = new THREE.InstancedBufferAttribute(new Float32Array(total * 2), 2)
  geo.setAttribute('from', from)
  geo.setAttribute('dir', dir)
  geo.setAttribute('info', info)
  geo.instanceCount = total
  const spread = portrait ? 3.6 : 8.4
  for (let i = 0; i < N; i++) {
    const row = i % 2
    from.setXYZ(i, ((i + 0.5) / N - 0.5) * 2 * spread, row ? 9.2 : 1.5, wallZ + 0.7)
    info.setXY(i, 0, rnd())
  }
  for (let i = 0; i < LASERS; i++) {
    const side = i % 2 ? 1 : -1
    from.setXYZ(N + i, side * spread * 0.62, 6.9, wallZ + 0.8)
    info.setXY(N + i, 1, (i >> 1) / (LASERS / 2 - 1))
  }
  const beams = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { mood, time, energy, laser: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute vec3 from,dir; attribute vec2 info; varying vec2 vB; varying float vL,vS; varying vec3 vW;
        void main(){
          float len=info.x>.5?26.:17.;
          vec3 p=from+dir*len*position.y;
          vec3 side=normalize(cross(dir,cameraPosition-p));
          float w=info.x>.5?.014:mix(.05,1.05,position.y);
          p+=side*position.x*w;
          vB=vec2(position.x,position.y); vL=info.x; vS=info.y; vW=p;
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vB; varying float vL,vS; varying vec3 vW; uniform vec3 mood; uniform float time,energy,laser; ${NOISE}
        void main(){
          float smoke=.3+1.15*fbm(vW.xy*.55+vec2(time*.16+vS,-time*.1));
          float a=vL>.5 ? smoothstep(1.,.1,abs(vB.x))*(.55+.6*smoke)*laser*exp(-vB.y*.7)*1.5
                        : pow(1.-abs(vB.x),1.7)*exp(-vB.y*2.6)*(1.-vB.y)*smoke*.42*energy*mix(1.,.55,step(.6,mood.g));
          vec3 c=vL>.5 ? mix(vec3(1.6,.06,.05),vec3(1.5,1.1,.85),step(.6,mood.g)) : mix(mood,vec3(1.),.12*exp(-vB.y*9.));
          gl_FragColor=vec4(c*a,1.);
        }`,
    }),
  )
  beams.frustumCulled = false
  beams.renderOrder = 1
  scene.add(beams)
  const v = new THREE.Vector3()
  const swing = (now: number, part: number, index: number) => {
    for (let i = 0; i < N; i++) {
      const top = i % 2
      const q = i / N - 0.5
      const fan = Math.sin(now * 0.55 + index * 1.7) * 0.6
      const cross = Math.cos(now * 0.37 + index)
      v.set(q * (1.2 + fan) + (top ? -1 : 1) * cross * 0.32, top ? -0.62 - 0.22 * Math.sin(now * 0.7 + i) : 0.8 + 0.2 * Math.sin(now * 0.5 + i * 0.8), 0.75).normalize()
      dir.setXYZ(i, v.x, v.y, v.z)
    }
    for (let i = 0; i < LASERS; i++) {
      const side = i % 2 ? 1 : -1
      const f = (i >> 1) / (LASERS / 2 - 1) - 0.5
      const tilt = -0.2 + 0.16 * Math.sin(now * 0.8 + index)
      v.set(-side * 0.22 + f * (0.9 + 0.5 * Math.sin(now * 0.43)), tilt + Math.abs(f) * 0.12 * side, 1).normalize()
      dir.setXYZ(N + i, v.x, v.y, v.z)
    }
    dir.needsUpdate = true
    void part
  }

  // Mirror ball.
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(portrait ? 0.85 : 1.05, 48, 32),
    new THREE.ShaderMaterial({
      uniforms: { mood, time, energy },
      vertexShader: 'varying vec3 vN,vV; varying vec2 vUv; void main(){ vUv=uv; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: /* glsl */ `
        varying vec3 vN,vV; varying vec2 vUv; uniform vec3 mood; uniform float time,energy; ${NOISE}
        void main(){
          vec2 g=vUv*vec2(56.,28.); vec2 id=floor(g), f=fract(g);
          float seam=smoothstep(0.,.1,f.x)*smoothstep(1.,.9,f.x)*smoothstep(0.,.12,f.y)*smoothstep(1.,.88,f.y);
          vec3 n=normalize(vN+(vec3(hash(id),hash(id+9.),hash(id+21.))-.5)*.16);
          vec3 r=reflect(-vV,n);
          float env=pow(max(0.,sin(r.x*7.+time*.4)*sin(r.y*6.+1.)*sin(r.z*5.)),2.);
          float key=pow(max(dot(r,normalize(vec3(.5,.6,.5))),0.),22.)+pow(max(dot(r,normalize(vec3(-.7,-.1,-.5))),0.),10.)*.7;
          float rim=pow(1.-max(dot(vN,vV),0.),2.5);
          vec3 c=mood*(.05+env*.7+rim*.6)+vec3(1.7,1.4,1.1)*key;
          gl_FragColor=vec4(c*seam*(.4+energy),1.);
        }`,
    }),
  )
  ball.position.set(portrait ? 0 : -4.2, portrait ? 7.5 : 6.1, portrait ? -9.5 : -9)
  scene.add(ball)

  // Specks of light thrown off the ball, drifting over everything.
  const specks: number[] = []
  for (let i = 0; i < (light ? 160 : 260); i++) specks.push(rnd() * 6.283, rnd(), rnd())
  const speckMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    uniforms: { mood, time, energy, px: { value: 900 }, from: { value: ball.position } },
    vertexShader: 'uniform float time,px,energy; varying float vA; void main(){ float a=position.x+time*.16; float r=5.+position.z*9.; vec3 p=vec3(cos(a)*r,position.y*9.,-9.+sin(a)*r*.6); vec4 v=viewMatrix*vec4(p,1.); vA=energy*smoothstep(1.,3.,-v.z)*(.4+.6*position.z); gl_Position=projectionMatrix*v; gl_PointSize=clamp(.1*px/max(-v.z,.5),1.5,22.); }',
    fragmentShader: 'varying float vA; uniform vec3 mood; void main(){ vec2 q=abs(gl_PointCoord-.5); float a=smoothstep(.5,.1,max(q.x,q.y*1.4)); gl_FragColor=vec4(mix(mood,vec3(1.,.85,.7),.5)*a*vA*.75,1.); }',
  })
  const speckPoints = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(specks, 3)), speckMat)
  speckPoints.frustumCulled = false
  scene.add(speckPoints)

  const boards = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 24).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({ uniforms: { mood }, vertexShader: PASS_UV, fragmentShader: 'varying vec2 vUv; uniform vec3 mood; void main(){ gl_FragColor=vec4(mood*.035*smoothstep(.35,.95,vUv.y),1.); }' }),
  )
  boards.position.set(0, -0.1, -4.5)
  scene.add(boards)

  // The floor.
  const people: Person[] = []
  for (let z = -11.6; z < -1.5; z += light ? 0.75 : 0.62) {
    const half = Math.max(1.6, (-z + 2) * (portrait ? 0.36 : 0.8))
    const gap = 0.56 + 0.012 * -z
    for (let x = -half; x < half; x += gap) {
      const near = z > -3.6
      // Keep a gap in front of you, so the booth is never hidden.
      if (z > -4.4 && Math.abs(x) < 0.55) continue
      const down = rnd() < 0.5 ? [2, 5, 7][Math.floor(rnd() * 3)] : Math.floor(rnd() * 8)
      people.push({ x: x + rnd() * 0.34, y: -0.12, z: z + rnd() * 0.4, height: 1.6 + rnd() * 0.26, pose: near ? [2, 5, 7, 0, 4][Math.floor(rnd() * 5)] : down, flip: rnd() < 0.5, beat: rnd() * 2, soft: clamp((z + 5.2) * 0.75, 0, 2.6) })
    }
  }
  const crowd = makePeople(people, peopleTexture(FLOOR_POSES))
  crowd.material.uniforms.fogDepth.value = 0.03
  crowd.mesh.renderOrder = 3
  scene.add(crowd.mesh)

  const now = new THREE.Color()
  return {
    scene,
    view(t: number, clock: number): View {
      const p = t - 3
      const push = track(p, [[0, 3.4], [0.16, 0.6], [1, -0.9]])
      const drift = Math.sin(p * 9) * 0.3
      return {
        at: new THREE.Vector3(drift, 1.86 + Math.sin(clock * 0.9) * 0.015 + smooth(0.86, 1, p) * 1.6, push),
        look: new THREE.Vector3(drift * 0.2, portrait ? 3.9 : 3.7, wallZ),
        fov: portrait ? 56 : 46,
        roll: Math.sin(p * 7) * 0.02,
      }
    },
    update(t: number, clock: number, px: number) {
      time.value = clock
      const { index, part } = actAt(t, acts.length)
      energy.value = smooth(3.0, 3.14, t) * (0.86 + 0.3 * smooth(0.45, 0.6, part) * Math.pow(1 - ((clock * 2.133) % 1), 2))
      const m = MOODS[index % MOODS.length]
      const prev = MOODS[Math.max(0, index - 1) % MOODS.length]
      now.setRGB(prev[0], prev[1], prev[2]).lerp(new THREE.Color().setRGB(m[0], m[1], m[2]), smooth(0, 0.08, part))
      mood.value.set(now.r, now.g, now.b)
      wall.name.value = names[index] ?? blank
      const photo = photos[index]
      wall.photo.value = photo ?? blank
      wall.hasPhoto.value = photo ? 1 : 0
      const img = photo?.image as { width: number; height: number } | undefined
      wall.photoAspect.value = img ? img.width / img.height : 1
      wall.part.value = part
      wall.seed.value = index
      ;(beams.material as THREE.ShaderMaterial).uniforms.laser.value = energy.value * (index % 2 ? 1 : smooth(0.45, 0.6, part))
      swing(clock + part * 2, part, index)
      ball.rotation.y = clock * 0.16 + t
      crowd.material.uniforms.time.value = clock
      crowd.material.uniforms.bounce.value = 1
      crowd.material.uniforms.rim.value.copy(mood.value).multiplyScalar(0.7)
      crowd.material.uniforms.fog.value.copy(mood.value).multiplyScalar(0.05)
      speckMat.uniforms.px.value = px
    },
  }
}

/** The booth: decks, mixer, a monitor each side, and someone in headphones leaning into the mix. */
function boothTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 640
  const g = canvas.getContext('2d')!
  g.fillStyle = '#000'
  drawPerson(g, 512, 780, 690, { arms: [[[0.1, 0.13], [0.09, 0.27]], [[0.09, 0.14], [0.02, 0.28]]], hat: 'cap', bulk: 1.02, lean: 0.012, legs: 'none' })
  // Headphones.
  g.lineWidth = 12
  g.strokeStyle = '#000'
  g.beginPath()
  g.arc(528, 132, 40, Math.PI * 0.95, Math.PI * 2.05)
  g.stroke()
  g.fillRect(480, 126, 17, 36)
  g.fillRect(560, 126, 17, 36)
  // Table and kit.
  g.fillRect(150, 400, 724, 240)
  g.fillRect(210, 376, 190, 30)
  g.fillRect(430, 366, 160, 40)
  g.fillRect(620, 376, 190, 30)
  for (const x of [60, 874]) {
    g.fillRect(x, 250, 90, 390)
  }
  // Front of the booth: a row of lit tubes.
  g.fillStyle = '#0f0'
  for (let i = 0; i < 25; i++) {
    const h = 60 + Math.abs(Math.sin(i * 1.3) + Math.sin(i * 0.53)) * 55
    g.fillRect(176 + i * 27.4, 536 - h / 2, 7, h)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.anisotropy = 4
  return tex
}
