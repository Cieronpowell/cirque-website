import * as THREE from 'three'

type P = [number, number]
type Pose = {
  /** Shoulder-to-hand paths: elbow then hand, from the shoulder, in heights. Left then right. */
  arms: [P, P][]
  hat: 'none' | 'toque' | 'hood' | 'bun' | 'long' | 'cap' | 'helmet'
  /** Jackets make people wider. */
  bulk: number
  lean: number
  legs: 'apart' | 'step' | 'none'
  /** A winter coat: straight sides, a thick collar and sleeves. */
  coat?: boolean
}

const down: [P, P] = [[0.035, 0.165], [0.03, 0.31]]
const pocket: [P, P] = [[0.07, 0.15], [0.0, 0.27]]

/** Eight people in winter coats, waiting or walking. */
export const STREET_POSES: Pose[] = [
  { arms: [pocket, pocket], hat: 'toque', bulk: 1.18, lean: 0, legs: 'apart', coat: true },
  { arms: [down, pocket], hat: 'long', bulk: 1.08, lean: 0.01, legs: 'apart', coat: true },
  { arms: [pocket, [[0.075, 0.12], [0.02, 0.05]]], hat: 'cap', bulk: 1.15, lean: -0.012, legs: 'step', coat: true },
  { arms: [pocket, pocket], hat: 'hood', bulk: 1.25, lean: 0.015, legs: 'apart', coat: true },
  { arms: [down, down], hat: 'bun', bulk: 1.05, lean: 0, legs: 'step', coat: true },
  { arms: [[[0.07, 0.13], [-0.03, 0.17]], pocket], hat: 'none', bulk: 1.12, lean: 0, legs: 'apart', coat: true },
  { arms: [pocket, down], hat: 'toque', bulk: 1.2, lean: -0.02, legs: 'step', coat: true },
  { arms: [[[0.06, 0.15], [-0.05, 0.2]], [[0.06, 0.15], [-0.05, 0.2]]], hat: 'cap', bulk: 1.35, lean: 0, legs: 'apart', coat: true },
]

/** Eight people on the dance floor. */
export const FLOOR_POSES: Pose[] = [
  { arms: [[[0.075, -0.1], [0.06, -0.28]], down], hat: 'none', bulk: 1, lean: 0.01, legs: 'none' },
  { arms: [[[0.09, -0.07], [0.05, -0.25]], [[0.08, -0.1], [0.075, -0.29]]], hat: 'long', bulk: 0.94, lean: 0, legs: 'none' },
  { arms: [down, down], hat: 'cap', bulk: 1.04, lean: -0.01, legs: 'none' },
  { arms: [[[0.1, -0.02], [0.13, -0.19]], [[0.07, -0.11], [0.02, -0.28]]], hat: 'none', bulk: 1, lean: 0.02, legs: 'none' },
  { arms: [down, [[0.06, -0.12], [0.085, -0.31]]], hat: 'bun', bulk: 0.92, lean: 0, legs: 'none' },
  { arms: [down, down], hat: 'long', bulk: 0.95, lean: 0.015, legs: 'none' },
  { arms: [[[0.08, 0.06], [0.1, -0.1]], down], hat: 'toque', bulk: 1.05, lean: 0, legs: 'none' },
  { arms: [down, down], hat: 'none', bulk: 1.06, lean: -0.015, legs: 'none' },
]

/** Fills the shape swept between two circles: a limb. */
function limb(g: CanvasRenderingContext2D, x0: number, y0: number, r0: number, x1: number, y1: number, r1: number) {
  const a = Math.atan2(y1 - y0, x1 - x0)
  const d = Math.hypot(x1 - x0, y1 - y0) || 1
  const k = Math.acos(Math.max(-1, Math.min(1, (r0 - r1) / d)))
  g.beginPath()
  g.arc(x0, y0, r0, a + k, a - k + Math.PI * 2)
  g.arc(x1, y1, r1, a - k, a + k)
  g.closePath()
  g.fill()
}

/** One person from behind. (x, y) is the ground between their feet, h their height in pixels. */
export function drawPerson(g: CanvasRenderingContext2D, x: number, y: number, h: number, pose: Pose) {
  const u = (v: number) => v * h
  const lean = u(pose.lean)
  const b = pose.bulk
  const hx = x + lean * 2
  const top = y - u(0.925)
  g.save()
  // Head, a touch narrower at the jaw.
  g.beginPath()
  g.moveTo(hx - u(0.043), top)
  g.bezierCurveTo(hx - u(0.05), top - u(0.075), hx + u(0.05), top - u(0.075), hx + u(0.043), top)
  g.bezierCurveTo(hx + u(0.042), top + u(0.04), hx + u(0.024), top + u(0.062), hx, top + u(0.063))
  g.bezierCurveTo(hx - u(0.024), top + u(0.062), hx - u(0.042), top + u(0.04), hx - u(0.043), top)
  g.fill()
  // Ears break up the outline.
  g.beginPath()
  g.ellipse(hx - u(0.044), top + u(0.012), u(0.007), u(0.014), 0.1, 0, 7)
  g.ellipse(hx + u(0.044), top + u(0.012), u(0.007), u(0.014), -0.1, 0, 7)
  g.fill()
  const shoulder = y - u(0.805)
  limb(g, hx, top + u(0.03), u(0.029), x + lean, shoulder + u(0.02), u(0.04))
  switch (pose.hat) {
    case 'toque':
      g.beginPath()
      g.moveTo(hx - u(0.05), top - u(0.004))
      g.bezierCurveTo(hx - u(0.056), top - u(0.085), hx + u(0.056), top - u(0.085), hx + u(0.05), top - u(0.004))
      g.fill()
      g.beginPath()
      g.arc(hx + u(0.004), top - u(0.075), u(0.016), 0, 7)
      g.fill()
      break
    case 'cap':
      g.beginPath()
      g.ellipse(hx, top - u(0.022), u(0.049), u(0.036), 0, Math.PI, 0)
      g.fill()
      g.beginPath()
      g.ellipse(hx + u(0.045), top - u(0.018), u(0.03), u(0.008), 0.12, 0, 7)
      g.fill()
      break
    case 'helmet':
      g.beginPath()
      g.ellipse(hx, top - u(0.004), u(0.06), u(0.062), 0, 0, 7)
      g.fill()
      break
    case 'hood':
      g.beginPath()
      g.moveTo(hx - u(0.075), shoulder + u(0.03))
      g.bezierCurveTo(hx - u(0.075), top - u(0.09), hx + u(0.07), top - u(0.095), hx + u(0.075), shoulder + u(0.03))
      g.fill()
      break
    case 'bun':
      g.beginPath()
      g.ellipse(hx + u(0.004), top - u(0.066), u(0.024), u(0.02), 0, 0, 7)
      g.fill()
      break
    case 'long':
      g.beginPath()
      g.moveTo(hx - u(0.047), top - u(0.01))
      g.bezierCurveTo(hx - u(0.052), top - u(0.075), hx + u(0.052), top - u(0.075), hx + u(0.047), top - u(0.01))
      g.bezierCurveTo(hx + u(0.056), top + u(0.06), hx + u(0.06), top + u(0.12), hx + u(0.044), top + u(0.17))
      g.quadraticCurveTo(hx, top + u(0.2), hx - u(0.046), top + u(0.165))
      g.bezierCurveTo(hx - u(0.062), top + u(0.11), hx - u(0.055), top + u(0.05), hx - u(0.047), top - u(0.01))
      g.fill()
      break
  }
  // Trapezius into shoulders, then the body.
  const sw = u(0.112) * b
  const hip = y - u(0.47)
  const hw = u(0.082) * b
  const sx = x + lean
  const thick = pose.coat ? 1.4 : 1
  if (pose.coat) {
    // Collar and a boxy coat to the top of the thigh.
    g.beginPath()
    g.ellipse(sx, shoulder - u(0.018), u(0.062), u(0.034), 0, 0, 7)
    g.fill()
    const hem = y - u(0.4)
    g.beginPath()
    g.moveTo(sx - sw * 0.96, shoulder + u(0.03))
    g.bezierCurveTo(sx - sw * 1.08, shoulder + u(0.2), x - sw * 0.98, hem - u(0.06), x - sw * 0.94, hem)
    g.quadraticCurveTo(x, hem + u(0.012), x + sw * 0.94, hem)
    g.bezierCurveTo(x + sw * 0.98, hem - u(0.06), sx + sw * 1.08, shoulder + u(0.2), sx + sw * 0.96, shoulder + u(0.03))
    g.fill()
  }
  g.beginPath()
  g.moveTo(sx - u(0.03), shoulder - u(0.022))
  g.quadraticCurveTo(sx - sw * 0.6, shoulder - u(0.002), sx - sw, shoulder + u(0.03))
  g.bezierCurveTo(sx - sw * 1.04, shoulder + u(0.12), x - hw * 0.93, hip - u(0.12), x - hw, hip + u(0.03))
  g.lineTo(x + hw, hip + u(0.03))
  g.bezierCurveTo(x + hw * 0.93, hip - u(0.12), sx + sw * 1.04, shoulder + u(0.12), sx + sw, shoulder + u(0.03))
  g.quadraticCurveTo(sx + sw * 0.6, shoulder - u(0.002), sx + u(0.03), shoulder - u(0.022))
  g.fill()
  pose.arms.forEach(([e, w], i) => {
    const s = i ? 1 : -1
    const ax = sx + s * (sw - u(0.022))
    const ay = shoulder + u(0.038)
    const ex = ax + s * u(e[0])
    const ey = ay + u(e[1])
    const wx = ax + s * u(w[0])
    const wy = ay + u(w[1])
    limb(g, ax, ay, u(0.034) * b * thick, ex, ey, u(0.026) * b * thick)
    limb(g, ex, ey, u(0.026) * b * thick, wx, wy, u(0.018) * thick)
    // A hand: palm, and a few loose fingers when it's in the air.
    const a = Math.atan2(wy - ey, wx - ex)
    limb(g, wx, wy, u(0.017), wx + Math.cos(a) * u(0.022), wy + Math.sin(a) * u(0.022), u(0.018))
    if (w[1] < 0)
      for (const f of [-0.5, -0.17, 0.14, 0.46]) limb(g, wx + Math.cos(a) * u(0.024), wy + Math.sin(a) * u(0.024), u(0.007), wx + Math.cos(a + f) * u(0.062), wy + Math.sin(a + f) * u(0.062), u(0.0045))
  })
  if (pose.legs !== 'none') {
    const step = pose.legs === 'step'
    const feet = [x - u(step ? 0.035 : 0.062), x + u(step ? 0.055 : 0.066)]
    feet.forEach((fx, i) => {
      const s = i ? 1 : -1
      const knee = y - u(0.26) + (step && i ? -u(0.01) : 0)
      const fy = y - u(0.03) - (step && i ? u(0.03) : 0)
      limb(g, x + s * u(0.04) * b, hip, u(0.048) * b, x + s * u(0.05), knee, u(0.035))
      limb(g, x + s * u(0.05), knee, u(0.035), fx, fy, u(0.025))
      limb(g, fx, fy + u(0.008), u(0.024), fx + s * u(0.022), fy + u(0.014), u(0.018))
    })
  } else g.fillRect(x - hw, hip, hw * 2, y - hip)
  g.restore()
}

export const PEOPLE_COLUMNS = 4
/** How much taller a cell of the sheet is than the person in it, leaving room for raised arms. */
export const HEADROOM = 1.28

/** Eight silhouettes on one sheet, four across. */
export function peopleTexture(poses: Pose[], cell = 256) {
  const canvas = document.createElement('canvas')
  canvas.width = cell * PEOPLE_COLUMNS
  canvas.height = cell * 2 * 2
  const g = canvas.getContext('2d')!
  g.fillStyle = '#fff'
  poses.forEach((pose, i) => {
    const row = Math.floor(i / PEOPLE_COLUMNS)
    drawPerson(g, ((i % PEOPLE_COLUMNS) + 0.5) * cell, (row + 1) * cell * 2 - 2, (cell * 2) / HEADROOM, pose)
  })
  const tex = new THREE.CanvasTexture(canvas)
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.anisotropy = 4
  return tex
}

export type Person = { x: number; y: number; z: number; height: number; pose: number; flip?: boolean; beat?: number; soft?: number }

/** Upright cut-outs lit from in front, so only their edges catch the light. */
export function makePeople(people: Person[], map: THREE.Texture) {
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  // Back to front, so soft edges blend over whoever is behind.
  const sorted = [...people].sort((a, b) => a.z - b.z)
  geometry.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(sorted.flatMap((p) => [p.x, p.y, p.z, p.height])), 4))
  geometry.setAttribute('kind', new THREE.InstancedBufferAttribute(new Float32Array(sorted.flatMap((p) => [p.pose, p.flip ? -1 : 1, p.beat ?? 0, p.soft ?? 0])), 4))
  geometry.instanceCount = sorted.length
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      map: { value: map },
      time: { value: 0 },
      bounce: { value: 0 },
      rim: { value: new THREE.Vector3(1, 0.3, 0.1) },
      body: { value: new THREE.Vector3(0.012, 0.007, 0.007) },
      fog: { value: new THREE.Vector3(0.02, 0.008, 0.008) },
      fogDepth: { value: 0.02 },
    },
    vertexShader: /* glsl */ `
      attribute vec4 at,kind; uniform float time,bounce; varying vec2 vUv,vCell; varying float vD,vSoft,vH;
      void main(){
        float phase=kind.z;
        // 128 beats a minute, everyone a little early or late.
        float b=abs(sin((time*2.133+phase*.12)*3.14159));
        vec3 p=at.xyz;
        float w=at.w*${(HEADROOM / 2).toFixed(3)};
        float sway=sin(time*1.6+phase*6.)*.03*bounce;
        p.x+=position.x*w+sway*position.y;
        p.y+=position.y*at.w*${HEADROOM.toFixed(3)}+(1.-b)*.07*bounce*(.4+.6*fract(phase*7.3));
        vec2 cell=vec2(mod(kind.x,4.),1.-floor(kind.x/4.));
        vec2 u=uv; if(kind.y<0.) u.x=1.-u.x;
        vUv=(cell+vec2(u.x*.996+.002,u.y*.996+.002))/vec2(4.,2.); vCell=u; vSoft=kind.w; vH=position.y;
        vec4 v=viewMatrix*vec4(p,1.); vD=-v.z;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map; uniform vec3 rim,body,fog; uniform float fogDepth; varying vec2 vUv,vCell; varying float vD,vSoft,vH;
      float A(vec2 o){ return texture2D(map,vUv+o,vSoft).a; }
      void main(){
        float a=A(vec2(0.)); if(a<.01) discard;
        float e=.0013*(1.+vSoft);
        float edge=clamp(a*2.-A(vec2(0.,e*2.2))-.5*A(vec2(e,e))-.5*A(vec2(-e,e)),0.,1.);
        // A broad, soft fall of light on the shoulders under the thin bright edge.
        float fall=clamp(a-texture2D(map,vUv+vec2(0.,.022),3.5+vSoft).a,0.,1.);
        edge=edge*.6+fall*fall*.13;
        vec3 c=body+rim*edge*smoothstep(.25,.8,vH)/(1.+vSoft*1.3);
        c=mix(c,fog,1.-exp(-vD*fogDepth));
        gl_FragColor=vec4(c,a);
      }`,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  return { mesh, material }
}
